"""
cogs/music.py
-------------
Music / DJ commands gated behind the music role stored in MongoDB.
Supports BOTH YouTube (URLs & search) and Spotify (track/album/playlist links)
by resolving Spotify metadata and streaming via yt-dlp + FFmpeg.
"""
import asyncio
from concurrent.futures import ProcessPoolExecutor
import difflib
import json
import logging
import re
import shutil
import time
from typing import Optional
import urllib.parse
import urllib.request

import aiohttp
import discord
from discord.ext import commands
import yt_dlp

try:
    import imageio_ffmpeg
except ImportError:
    imageio_ffmpeg = None

from utils.checks import is_music_dj
from utils.dave_patch import apply_dave_patch
from utils.db import curated_libraries_col, music_playlists_col
from utils.music_ui import (
    AUDIO_FILTERS,
    MusicDashboardView,
    get_track_stats,
    render_now_playing_card,
    seed_curated_libraries,
)

apply_dave_patch()

log = logging.getLogger("music")
FFMPEG_EXE = shutil.which("ffmpeg") or (imageio_ffmpeg.get_ffmpeg_exe() if imageio_ffmpeg else "ffmpeg")

SPOTIFY_RE = re.compile(r"https?://open\.spotify\.com/(track|album|playlist)/([A-Za-z0-9]+)")

YDL_OPTS = {
    "format": "bestaudio/best",
    "noplaylist": True,
    "quiet": True,
    "no_warnings": True,
    "default_search": "ytsearch",
    "source_address": "0.0.0.0",
    "socket_timeout": 12,
    "extractor_args": {"youtube": {"player_client": ["android_vr", "ios", "tv", "web_safari"]}},
}

FFMPEG_BEFORE_BASE = (
    "-reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 2 "
    "-reconnect_on_network_error 1 -reconnect_on_http_error 4xx,5xx "
    "-thread_queue_size 1024 -fflags +discardcorrupt"
)
FFMPEG_OPTS = {
    "before_options": FFMPEG_BEFORE_BASE,
    "options": "-vn",
}


class MusicQueue:
    """Minimal per-guild music queue."""

    def __init__(self):
        self.queue: list[dict] = []
        self.current: Optional[dict] = None
        self.voice_client: Optional[discord.VoiceClient] = None
        self.loop: bool = False
        self.autoplay: bool = False
        self.audio_filter: str = "reset"
        self.volume: float = 0.8
        self._restarting_filter: bool = False
        self.started_at: float = 0.0
        self.paused_at: Optional[float] = None
        self.paused_total: float = 0.0
        self.dashboard_message: Optional[discord.Message] = None
        self.progress_task: Optional[asyncio.Task] = None
        self.recent_titles: list[str] = []

    def start_timer(self):
        self.started_at = time.monotonic()
        self.paused_at = None
        self.paused_total = 0.0

    def mark_paused(self):
        if self.paused_at is None:
            self.paused_at = time.monotonic()

    def mark_resumed(self):
        if self.paused_at is not None:
            self.paused_total += time.monotonic() - self.paused_at
            self.paused_at = None

    def get_elapsed(self) -> int:
        if self.started_at <= 0:
            return 0
        now = self.paused_at if self.paused_at is not None else time.monotonic()
        return max(0, int(now - self.started_at - self.paused_total))


async def resolve_spotify_query(url: str) -> Optional[dict]:
    """Resolve a Spotify URL to title/thumbnail via Spotify's public oEmbed API (no API key needed)."""
    oembed_url = f"https://open.spotify.com/oembed?url={url}"
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(oembed_url, timeout=aiohttp.ClientTimeout(total=6)) as resp:
                if resp.status != 200:
                    return None
                data = await resp.json()
                return {
                    "title": data.get("title", ""),
                    "thumbnail": data.get("thumbnail_url", ""),
                    "provider": "Spotify",
                }
    except Exception:
        return None


async def resolve_spotify_playlist(url: str, limit: int = 50) -> list[dict]:
    """Extract track queries from a public Spotify playlist or album embed page."""
    match = SPOTIFY_RE.search(url)
    if not match:
        return []
    kind, sid = match.group(1), match.group(2)
    embed_url = f"https://open.spotify.com/embed/{kind}/{sid}"
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(embed_url, timeout=aiohttp.ClientTimeout(total=8)) as resp:
                if resp.status != 200:
                    return []
                html = await resp.text()
    except Exception:
        return []

    script_match = re.search(
        r'<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)</script>',
        html,
        re.DOTALL,
    )
    if not script_match:
        meta = await resolve_spotify_query(url)
        if meta and meta.get("title"):
            return [{"title": meta["title"], "search": f"{meta['title']} audio", "webpage_url": url}]
        return []

    try:
        payload = json.loads(script_match.group(1))
        entity = payload["props"]["pageProps"]["state"]["data"]["entity"]
        track_list = entity.get("trackList") or []
    except (KeyError, TypeError, json.JSONDecodeError):
        return []

    tracks = []
    for item in track_list[:limit]:
        title = (item.get("title") or "").strip()
        subtitle = (item.get("subtitle") or "").strip()
        if not title:
            continue
        display = f"{title} - {subtitle}" if subtitle else title
        tracks.append({
            "title": display,
            "search": f"{display} audio",
            "webpage_url": url,
        })
    return tracks


def _norm_tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(t) >= 2]


def _clean_search_text(q: str, strip_all_brackets: bool = False) -> str:
    if strip_all_brackets:
        q = re.sub(r"[\[\(][^\]\)]*[\]\)]", " ", q)
    else:
        q = re.sub(
            r"[\[\(][^\]\)]*?(?:official|video|audio|lyric|lyrics|hd|4k|mv|status|visualizer|full song)[^\]\)]*?[\]\)]",
            " ",
            q,
            flags=re.I,
        )
    q = re.sub(r"[~|•]+", " ", q)
    return re.sub(r"\s+", " ", q).strip()


def _clean_youtube_watch_url(url: str) -> str:
    """Strip radio/mix query params so single-track URLs resolve as a single video."""
    try:
        parsed = urllib.parse.urlparse(url)
        host = parsed.netloc.lower()
        if "youtube.com" in host or "youtu.be" in host:
            if "youtu.be" in host:
                vid = parsed.path.strip("/").split("/")[0]
            else:
                vid = (urllib.parse.parse_qs(parsed.query).get("v") or [None])[0]
            if vid:
                return f"https://www.youtube.com/watch?v={vid}"
    except Exception:
        pass
    return url


def _resolve_canonical_meta(query: str) -> tuple[str, str, str]:
    """Resolve canonical song title, artist, and thumbnail for YouTube URLs or fuzzy search queries."""
    q = query.strip()
    if q.startswith("http"):
        clean_u = _clean_youtube_watch_url(q)
        try:
            oe = f"https://www.youtube.com/oembed?url={urllib.parse.quote(clean_u, safe='')}&format=json"
            with urllib.request.urlopen(oe, timeout=5) as r:
                d = json.loads(r.read().decode())
                return d.get("title") or "", d.get("author_name") or "", d.get("thumbnail_url") or ""
        except Exception:
            return "", "", ""

    # Use YouTube flat search first (fuzzy/phonetic spelling safe, avoids video stream bot-check)
    try:
        flat_opts = {"quiet": True, "no_warnings": True, "extract_flat": True, "ignoreerrors": True, "socket_timeout": 6}
        with yt_dlp.YoutubeDL(flat_opts) as ydl:
            res = ydl.extract_info(f"ytsearch3:{q}", download=False)
            entries = [e for e in (res.get("entries") or []) if e and e.get("title")]
            if entries:
                return entries[0]["title"], entries[0].get("channel") or entries[0].get("uploader") or "", ""
    except Exception:
        pass

    # Fallback to Apple iTunes Search API for typo/canonical artist+title resolution
    try:
        api = f"https://itunes.apple.com/search?term={urllib.parse.quote(q)}&media=music&limit=3"
        with urllib.request.urlopen(api, timeout=5) as r:
            items = json.loads(r.read().decode()).get("results") or []
            if items:
                return items[0].get("trackName") or q, items[0].get("artistName") or "", ""
    except Exception:
        pass
    return q, "", ""


def _score_audio_candidate(entry: dict, target_title: str, target_artist: str = "") -> float:
    """Rank playable SoundCloud candidates against resolved title, artist, modifiers, and duration."""
    etitle = (entry.get("title") or "").lower()
    eartist = (entry.get("artist") or entry.get("uploader") or "").lower()
    hay_tokens = _norm_tokens(f"{etitle} {eartist}")
    target_tokens = _norm_tokens(f"{target_title} {target_artist}")
    if not target_tokens or not hay_tokens:
        return 0.0

    score = 0.0
    for tok in set(target_tokens):
        best = max((difflib.SequenceMatcher(None, tok, h).ratio() for h in hay_tokens), default=0.0)
        if best >= 0.8:
            score += 2.0 * best

    clean_target = _clean_search_text(target_title).lower()
    score += 3.0 * difflib.SequenceMatcher(None, clean_target, etitle).ratio()

    for mod in ("slowed", "reverb", "lofi", "sped", "remix"):
        in_target = mod in target_title.lower()
        in_cand = mod in etitle
        if in_target and in_cand:
            score += 1.5
        elif not in_target and mod == "remix" and in_cand:
            score -= 0.8
    if "instrumental" in etitle and "instrumental" not in target_title.lower():
        score -= 0.7

    dur = entry.get("duration") or 0
    if 45 <= dur <= 480:
        score += 1.0
    elif 0 < dur < 35:
        score -= 2.0
    return score


def _ytdlp_extract_worker(search_term: str, opts: dict, is_playlist: bool = False) -> Optional[dict]:
    """Run yt-dlp extraction in a separate process with canonical + non-DRM SoundCloud fallback."""
    extract_target = _clean_youtube_watch_url(search_term) if (not is_playlist and search_term.startswith("http")) else search_term
    info = None
    with yt_dlp.YoutubeDL(opts) as ydl:
        try:
            info = ydl.extract_info(extract_target, download=False)
        except yt_dlp.utils.DownloadError:
            info = None

    fb_thumb = ""
    if not is_playlist:
        if info and "entries" in info and info["entries"]:
            info = info["entries"][0]
        if not info or not info.get("url"):
            ctitle, cartist, fb_thumb = _resolve_canonical_meta(search_term)
            target_label = ctitle or ("" if search_term.startswith("http") else search_term)

            queries: list[str] = []
            if ctitle:
                if cartist and cartist.lower() not in ctitle.lower():
                    queries.append(_clean_search_text(f"{ctitle} {cartist}"))
                queries.append(_clean_search_text(ctitle))
                stripped = _clean_search_text(ctitle, strip_all_brackets=True)
                if stripped:
                    queries.append(f"{stripped} {cartist}".strip() if (cartist and cartist.lower() not in stripped.lower()) else stripped)
            if not search_term.startswith("http"):
                queries.append(_clean_search_text(search_term))

            sc_opts = {
                "format": "bestaudio/best",
                "quiet": True,
                "no_warnings": True,
                "ignoreerrors": True,
                "socket_timeout": 10,
            }
            candidates: list[dict] = []
            seen_ids: set[str] = set()
            with yt_dlp.YoutubeDL(sc_opts) as sc_ydl:
                for q in dict.fromkeys(q for q in queries if q):
                    try:
                        sc_res = sc_ydl.extract_info(f"scsearch6:{q}", download=False)
                    except Exception:
                        continue
                    for entry in (sc_res.get("entries") or []):
                        if not entry or not entry.get("url"):
                            continue
                        eid = str(entry.get("id") or entry.get("url"))
                        if eid not in seen_ids:
                            seen_ids.add(eid)
                            candidates.append(entry)
                    if candidates and max(_score_audio_candidate(c, target_label, cartist) for c in candidates) >= 6.0:
                        break

            if candidates:
                info = max(candidates, key=lambda c: _score_audio_candidate(c, target_label, cartist))

    if not info:
        return None
    if is_playlist:
        raw_entries = info.get("entries") or [info]
        return {
            "entries": [
                {
                    "title": e.get("title") or "Unknown Track",
                    "webpage_url": e.get("webpage_url") or e.get("url") or "",
                    "url": e.get("url") or "",
                }
                for e in raw_entries
                if e
            ]
        }
    return {
        "title": info.get("title", "Unknown"),
        "artist": info.get("artist") or info.get("uploader") or info.get("channel") or "YouTube / SoundCloud Audio",
        "duration": info.get("duration"),
        "url": info.get("url"),
        "webpage_url": info.get("webpage_url", ""),
        "thumbnail": info.get("thumbnail") or fb_thumb or None,
        "http_headers": dict(info.get("http_headers") or {}),
    }


class Music(commands.Cog):
    """Music commands for DJs and music-enabled members (YouTube + Spotify)."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot
        self._queues: dict[int, MusicQueue] = {}
        self._extract_pool: Optional[ProcessPoolExecutor] = None

    def _get_extract_pool(self) -> Optional[ProcessPoolExecutor]:
        if self._extract_pool is None:
            try:
                self._extract_pool = ProcessPoolExecutor(max_workers=1)
            except Exception as exc:
                log.warning("Could not start ProcessPoolExecutor, using default thread pool: %s", exc)
        return self._extract_pool

    async def cog_load(self):
        try:
            await seed_curated_libraries()
        except Exception as exc:
            log.warning("Failed to seed curated libraries: %s", exc)

    async def cog_unload(self):
        if self._extract_pool is not None:
            self._extract_pool.shutdown(wait=False)
            self._extract_pool = None

    def _get_queue(self, guild_id: int) -> MusicQueue:
        if guild_id not in self._queues:
            self._queues[guild_id] = MusicQueue()
        return self._queues[guild_id]

    @staticmethod
    def _embed(color: discord.Color, title: str, description: str = "") -> discord.Embed:
        return discord.Embed(title=title, description=description, color=color)

    async def _extract(self, query: str) -> Optional[dict]:
        """Resolve Spotify links if present, then extract audio stream via yt-dlp."""
        search_term = query.strip()
        sp_meta = None
        if SPOTIFY_RE.search(search_term):
            sp_meta = await resolve_spotify_query(search_term)
            if sp_meta and sp_meta.get("title"):
                search_term = f"{sp_meta['title']} audio"

        loop = asyncio.get_event_loop()
        pool = self._get_extract_pool()
        info = await loop.run_in_executor(pool, _ytdlp_extract_worker, search_term, YDL_OPTS, False)
        if not info or not info.get("url"):
            return None
        if sp_meta and sp_meta.get("thumbnail") and not info.get("thumbnail"):
            info["thumbnail"] = sp_meta["thumbnail"]
        return info

    @staticmethod
    def _build_source(track: dict, volume: float, audio_filter: str = "reset") -> discord.PCMVolumeTransformer:
        """Create an FFmpeg PCM audio source wrapped with volume control and optional audio filter."""
        before = FFMPEG_BEFORE_BASE
        ua = track.get("user_agent")
        if ua:
            safe_ua = ua.replace('"', "")
            before = f'{before} -user_agent "{safe_ua}"'
        options = FFMPEG_OPTS["options"]
        af_chain = AUDIO_FILTERS.get(audio_filter, ("", "", "", ""))[3]
        if af_chain:
            options = f'{options} -af "{af_chain}"'
        raw = discord.FFmpegPCMAudio(
            track["url"],
            executable=FFMPEG_EXE,
            before_options=before,
            options=options,
        )
        return discord.PCMVolumeTransformer(raw, volume=volume)

    async def _extract_playlist(self, query: str, limit: int = 50) -> list[dict]:
        """Extract up to `limit` tracks from a YouTube or Spotify playlist/album URL."""
        cleaned = query.strip()
        sp_match = SPOTIFY_RE.search(cleaned)
        if sp_match and sp_match.group(1) in ("playlist", "album"):
            return await resolve_spotify_playlist(cleaned, limit=limit)

        loop = asyncio.get_event_loop()
        opts = {
            **YDL_OPTS,
            "noplaylist": False,
            "extract_flat": "in_playlist",
            "playlistend": limit,
        }
        pool = self._get_extract_pool()
        info = await loop.run_in_executor(pool, _ytdlp_extract_worker, cleaned, opts, True)
        if not info:
            return []

        entries = info.get("entries") or [info]
        tracks = []
        for entry in entries[:limit]:
            if not entry:
                continue
            entry_url = entry.get("webpage_url") or entry.get("url") or ""
            if entry_url and not entry_url.startswith("http"):
                entry_url = f"https://www.youtube.com/watch?v={entry_url}"
            title = entry.get("title") or "Unknown Track"
            if not entry_url:
                continue
            tracks.append({
                "title": title,
                "search": entry_url,
                "webpage_url": entry_url,
            })
        return tracks

    async def _resolve_and_play(self, guild_id: int, track: dict):
        """Resolve a lazy playlist track's stream URL and start playback."""
        mq = self._get_queue(guild_id)
        if not mq.voice_client or not mq.voice_client.is_connected():
            mq.current = None
            return
        info = await self._extract(track.get("search") or track.get("webpage_url") or track["title"])
        if not info or "url" not in info:
            self._play_next(guild_id)
            return
        track["url"] = info["url"]
        track["title"] = info.get("title", track["title"])
        track["artist"] = info.get("artist", track.get("artist", "YouTube / Spotify Audio"))
        track["duration"] = info.get("duration", track.get("duration"))
        track["thumbnail"] = info.get("thumbnail", track.get("thumbnail"))
        track["webpage_url"] = info.get("webpage_url", track.get("webpage_url", ""))
        track["user_agent"] = (info.get("http_headers") or {}).get("User-Agent", "")
        try:
            source = self._build_source(track, mq.volume, mq.audio_filter)
            mq.voice_client.play(source, after=lambda err: self._on_track_end(guild_id, err))
        except Exception as exc:
            log.error("Failed to start lazy track in guild %s: %s", guild_id, exc)
            self._play_next(guild_id)

    def _on_track_end(self, guild_id: int, error: Optional[Exception]):
        if error:
            log.error("Voice playback error in guild %s: %s", guild_id, error)
        mq = self._get_queue(guild_id)
        if mq._restarting_filter:
            mq._restarting_filter = False
            return
        if error and "NotReady" in str(error):
            # Stop rather than rapid-firing queue tracks when DAVE E2EE handshake isn't ready
            mq.current = None
            return
        self.bot.loop.call_soon_threadsafe(self._play_next, guild_id)

    def _play_next(self, guild_id: int):
        """Called when the current track ends; play the next or stop."""
        mq = self._get_queue(guild_id)
        prev = mq.current
        if mq.loop and prev:
            mq.queue.insert(0, prev)
        if not mq.queue:
            vc_ch = mq.voice_client.channel if mq.voice_client else None
            has_listeners = bool(vc_ch and any(not m.bot for m in vc_ch.members))
            if mq.autoplay and prev and mq.voice_client and mq.voice_client.is_connected() and has_listeners:
                prev_title = prev.get("title") or ""
                if prev_title and prev_title not in mq.recent_titles:
                    mq.recent_titles.append(prev_title)
                    mq.recent_titles = mq.recent_titles[-8:]
                styles = ("acoustic chill", "lofi remix", "top hits", "indie pop mix")
                hint = styles[len(mq.recent_titles) % len(styles)]
                artist = (prev.get("artist") or "").strip()
                query_seed = f"{artist} {hint}".strip() if artist and artist not in ("YouTube / SoundCloud Audio", "..") else f"{prev_title} {hint}"
                auto_track = {"title": f"{prev_title} · Up Next", "search": query_seed}
                mq.current = auto_track
                asyncio.run_coroutine_threadsafe(self._resolve_and_play(guild_id, auto_track), self.bot.loop)
                return
            mq.current = None
            return
        if not mq.voice_client or not mq.voice_client.is_connected():
            mq.current = None
            return
        track = mq.queue.pop(0)
        mq.current = track
        if "url" not in track:
            asyncio.run_coroutine_threadsafe(self._resolve_and_play(guild_id, track), self.bot.loop)
            return
        try:
            source = self._build_source(track, mq.volume, mq.audio_filter)
            mq.voice_client.play(source, after=lambda err: self._on_track_end(guild_id, err))
        except Exception as exc:
            log.error("Failed to start next track in guild %s: %s", guild_id, exc)
            self._play_next(guild_id)

    async def apply_filter_from_ui(self, interaction: discord.Interaction, filter_key: str, view: MusicDashboardView):
        """Apply one of the 14 FFmpeg audio filters live and refresh the dashboard card."""
        if not interaction.response.is_done():
            await interaction.response.defer()
        mq = self._get_queue(interaction.guild_id)
        mq.audio_filter = filter_key
        vc = interaction.guild.voice_client if interaction.guild else None
        if vc and mq.current and "url" in mq.current and (vc.is_playing() or vc.is_paused()):
            mq._restarting_filter = True
            vc.stop()
            source = self._build_source(mq.current, mq.volume, mq.audio_filter)
            vc.play(source, after=lambda err: self._on_track_end(interaction.guild_id, err))
        await view._refresh_card(interaction)

    async def get_api_state(self, guild_id: Optional[int] = None) -> dict:
        """Return real-time music player state, libraries, and filter list for the web UI."""
        await seed_curated_libraries()
        libs = await curated_libraries_col.find({}, {"_id": 0}).to_list(length=20)
        target_gid = guild_id
        if target_gid is None:
            for gid, mq in self._queues.items():
                if mq.current:
                    target_gid = gid
                    break
            if target_gid is None and self.bot.guilds:
                target_gid = self.bot.guilds[0].id

        mq = self._get_queue(target_gid) if target_gid else MusicQueue()
        guild = self.bot.get_guild(target_gid) if target_gid else None
        vc = guild.voice_client if guild else None
        current = None
        likes, stars, saves = 0, 0, 0
        if mq.current:
            tkey = mq.current.get("webpage_url") or mq.current.get("title", "")
            likes, stars, saves = await get_track_stats(tkey)
            current = {
                "title": mq.current.get("title", "Unknown"),
                "artist": mq.current.get("artist", "YouTube / Spotify Audio"),
                "duration": mq.current.get("duration") or 0,
                "thumbnail": mq.current.get("thumbnail") or "",
                "webpage_url": tkey,
            }
        return {
            "guildId": str(target_gid) if target_gid else None,
            "guildName": guild.name if guild else "Anushka",
            "vcConnected": bool(vc and vc.is_connected()),
            "vcName": vc.channel.name if (vc and vc.channel) else None,
            "playing": bool(vc and vc.is_playing()),
            "paused": bool(vc and vc.is_paused()),
            "loop": mq.loop,
            "autoplay": mq.autoplay,
            "volume": int(round(mq.volume * 100)),
            "filter": mq.audio_filter,
            "current": current,
            "likes": likes,
            "stars": stars,
            "saves": saves,
            "queue": [
                {
                    "title": t.get("title", "Unknown"),
                    "artist": t.get("artist", ""),
                    "duration": t.get("duration") or 0,
                    "thumbnail": t.get("thumbnail") or "",
                    "webpage_url": t.get("webpage_url") or "",
                }
                for t in mq.queue[:25]
            ],
            "libraries": libs,
            "filters": [
                {"key": k, "label": v[0], "emoji": v[1], "description": v[2]}
                for k, v in AUDIO_FILTERS.items()
            ],
        }

    async def api_action(self, payload: dict) -> dict:
        """Execute a live player control action from the 16:9 Midnight Web UI."""
        import random
        from datetime import datetime, timezone
        from utils.db import music_likes_col, music_stars_col

        action = (payload.get("action") or "").strip().lower()
        gid_raw = payload.get("guildId")
        gid = int(gid_raw) if gid_raw else None
        if gid is None:
            for k, v in self._queues.items():
                if v.current:
                    gid = k
                    break
            if gid is None and self.bot.guilds:
                gid = self.bot.guilds[0].id
        if gid is None:
            return {"ok": False, "error": "No guild connected"}

        mq = self._get_queue(gid)
        guild = self.bot.get_guild(gid)
        vc = guild.voice_client if guild else None

        if action == "pause" and vc and vc.is_playing():
            vc.pause()
        elif action == "resume" and vc and vc.is_paused():
            vc.resume()
        elif action == "toggle_pause" and vc:
            if vc.is_playing():
                vc.pause()
            elif vc.is_paused():
                vc.resume()
        elif action == "skip" and vc and (vc.is_playing() or vc.is_paused()):
            vc.stop()
        elif action == "stop":
            mq.queue.clear()
            mq.current = None
            mq.loop = False
            mq.autoplay = False
            if vc:
                vc.stop()
                await vc.disconnect()
        elif action == "loop":
            mq.loop = not mq.loop
        elif action == "autoplay":
            mq.autoplay = not mq.autoplay
        elif action == "shuffle" and len(mq.queue) > 1:
            random.shuffle(mq.queue)
        elif action == "volume":
            lvl = max(0, min(100, int(payload.get("value", 80))))
            mq.volume = lvl / 100
            if vc and vc.source and isinstance(vc.source, discord.PCMVolumeTransformer):
                vc.source.volume = mq.volume
        elif action == "filter":
            fkey = str(payload.get("value", "reset"))
            if fkey in AUDIO_FILTERS:
                mq.audio_filter = fkey
                if vc and mq.current and "url" in mq.current and (vc.is_playing() or vc.is_paused()):
                    mq._restarting_filter = True
                    vc.stop()
                    source = self._build_source(mq.current, mq.volume, mq.audio_filter)
                    vc.play(source, after=lambda err: self._on_track_end(gid, err))
        elif action in ("like", "star", "save") and mq.current:
            tkey = mq.current.get("webpage_url") or mq.current.get("title", "")
            uid = 0  # web dashboard user
            if action == "like":
                ex = await music_likes_col.find_one({"user_id": uid, "track_key": tkey})
                if ex:
                    await music_likes_col.delete_one({"_id": ex["_id"]})
                else:
                    await music_likes_col.insert_one({"user_id": uid, "track_key": tkey, "title": mq.current.get("title", ""), "created_at": datetime.now(timezone.utc).isoformat()})
            elif action == "star":
                ex = await music_stars_col.find_one({"user_id": uid, "track_key": tkey})
                if ex:
                    await music_stars_col.delete_one({"_id": ex["_id"]})
                else:
                    await music_stars_col.insert_one({"user_id": uid, "track_key": tkey, "title": mq.current.get("title", ""), "created_at": datetime.now(timezone.utc).isoformat()})
            elif action == "save":
                await music_playlists_col.update_one(
                    {"user_id": uid},
                    {"$addToSet": {"tracks": {"title": mq.current.get("title", ""), "webpage_url": tkey, "search": tkey}}, "$setOnInsert": {"name": "Dashboard Saved Playlist"}},
                    upsert=True,
                )
        elif action == "play_query" and vc and vc.is_connected():
            q = (payload.get("query") or "").strip()
            if q:
                info = await self._extract(q)
                if info and info.get("url"):
                    track = {
                        "title": info.get("title", q),
                        "artist": info.get("artist", "YouTube / Spotify Audio"),
                        "duration": info.get("duration"),
                        "thumbnail": info.get("thumbnail"),
                        "url": info["url"],
                        "webpage_url": info.get("webpage_url", ""),
                        "user_agent": (info.get("http_headers") or {}).get("User-Agent", ""),
                    }
                    mq.queue.clear()
                    mq.current = track
                    if vc.is_playing() or vc.is_paused():
                        mq._restarting_filter = True
                        vc.stop()
                    source = self._build_source(track, mq.volume, mq.audio_filter)
                    vc.play(source, after=lambda err: self._on_track_end(gid, err))

        return {"ok": True, "state": await self.get_api_state(gid)}

    async def _live_card_loop(self, guild_id: int, msg: discord.Message):
        """Periodically refresh the Now Playing card in Discord so elapsed time moves forward live."""
        try:
            while True:
                await asyncio.sleep(20)
                mq = self._get_queue(guild_id)
                guild = self.bot.get_guild(guild_id)
                vc = guild.voice_client if guild else None
                if not mq.current or not vc or not vc.is_connected() or mq.dashboard_message != msg:
                    break
                if vc.is_paused() or not vc.is_playing():
                    continue
                tkey = mq.current.get("webpage_url") or mq.current.get("title", "")
                likes, stars, saves = await get_track_stats(tkey)
                buf = await render_now_playing_card(
                    mq.current,
                    volume=mq.volume,
                    active_filter=mq.audio_filter,
                    paused=False,
                    likes=likes,
                    stars=stars,
                    saves=saves,
                    elapsed_sec=mq.get_elapsed(),
                )
                await msg.edit(attachments=[discord.File(buf, filename=f"now_playing_{int(time.monotonic() * 1000)}.png")])
        except (asyncio.CancelledError, discord.NotFound, discord.Forbidden, discord.HTTPException):
            pass

    async def _send_dashboard(self, ctx: commands.Context, mq: MusicQueue, track: dict, extra_note: str = ""):
        """Render the Now Playing card and send it with the interactive MusicDashboardView."""
        mq.start_timer()
        if mq.progress_task and not mq.progress_task.done():
            mq.progress_task.cancel()
        tkey = track.get("webpage_url") or track.get("title", "")
        likes, stars, saves = await get_track_stats(tkey)
        buf = await render_now_playing_card(
            track,
            volume=mq.volume,
            active_filter=mq.audio_filter,
            paused=False,
            likes=likes,
            stars=stars,
            saves=saves,
            elapsed_sec=0,
        )
        file = discord.File(buf, filename=f"now_playing_{int(time.monotonic() * 1000)}.png")
        view = MusicDashboardView(self, ctx.guild.id, track, active_filter=mq.audio_filter, paused=False)
        content = extra_note if extra_note else None
        msg = await ctx.send(content=content, file=file, view=view)
        mq.dashboard_message = msg
        mq.progress_task = asyncio.create_task(self._live_card_loop(ctx.guild.id, msg))

    async def _ensure_vc(self, ctx: commands.Context) -> Optional[discord.VoiceClient]:
        """Verify voice permissions and connect/move to the caller's voice channel."""
        if not ctx.author.voice:
            await ctx.send(embed=self._embed(discord.Color.red(), "❌ Not in VC", "Join a voice channel first."))
            return None

        target_channel = ctx.author.voice.channel
        perms = target_channel.permissions_for(ctx.guild.me)
        if not perms.connect or not perms.speak:
            await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "❌ Missing Voice Permissions",
                    f"I need **Connect** and **Speak** permissions in {target_channel.mention}.",
                )
            )
            return None

        mq = self._get_queue(ctx.guild.id)
        vc = ctx.voice_client
        if vc is None:
            vc = await target_channel.connect()
            mq.voice_client = vc
        elif vc.channel != target_channel:
            await vc.move_to(target_channel)
            mq.voice_client = vc

        # Ensure bot is not self-muted and allow DAVE/voice handshake to settle
        try:
            await ctx.guild.change_voice_state(channel=target_channel, self_mute=False, self_deaf=True)
        except Exception:
            pass
        await asyncio.sleep(0.3)

        if ctx.guild.me.voice and ctx.guild.me.voice.mute:
            await ctx.send(
                embed=self._embed(
                    discord.Color.orange(),
                    "⚠️ Server Muted",
                    "I am currently **server muted** in this VC — unmute me in Discord to hear audio.",
                )
            )
        return vc

    # ── playback commands ─────────────────────────────────────────────────

    @commands.hybrid_command(name="play", aliases=["p"])
    @is_music_dj()
    async def play(self, ctx: commands.Context, *, query: str):
        """Play a song from YouTube or Spotify (URL or search terms)."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        vc = await self._ensure_vc(ctx)
        if vc is None:
            return
        mq = self._get_queue(ctx.guild.id)

        info = await self._extract(query)

        if not info or "url" not in info:
            return await ctx.send(embed=self._embed(discord.Color.red(), "❌ Not Found", "Couldn't find anything for that query."))

        track = {
            "title": info.get("title", "Unknown"),
            "artist": info.get("artist", "YouTube / Spotify Audio"),
            "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail"),
            "url": info["url"],
            "webpage_url": info.get("webpage_url", ""),
            "user_agent": (info.get("http_headers") or {}).get("User-Agent", ""),
            "requester": ctx.author,
        }

        if vc.is_playing() or vc.is_paused():
            mq.queue.append(track)
            await ctx.send(
                embed=self._embed(
                    discord.Color.blurple(),
                    "📋 Added to Queue",
                    f"[{track['title']}]({track['webpage_url']})\nPosition: **{len(mq.queue)}**",
                )
            )
        else:
            mq.current = track
            try:
                source = self._build_source(track, mq.volume, mq.audio_filter)
                vc.play(source, after=lambda err: self._on_track_end(ctx.guild.id, err))
                conn = getattr(vc, "_connection", None)
                log.info(
                    "Playing '%s' in guild %s (channel=%s, opus_loaded=%s, volume=%.2f, mode=%s, dave_ver=%s, can_encrypt=%s, dave_sess=%s)",
                    track["title"],
                    ctx.guild.id,
                    vc.channel.name,
                    discord.opus.is_loaded(),
                    mq.volume,
                    getattr(conn, "mode", None),
                    getattr(conn, "dave_protocol_version", None),
                    getattr(conn, "can_encrypt", None),
                    bool(getattr(conn, "dave_session", None)),
                )
            except Exception as e:
                log.error("Audio playback initialization failed: %s", e)
                return await ctx.send(
                    embed=self._embed(
                        discord.Color.red(),
                        "❌ Audio Error",
                        f"Could not initialize audio playback: `{e}`",
                    )
                )
            await self._send_dashboard(ctx, mq, track)

    @commands.hybrid_command(name="playplaylist", aliases=["pp", "playlist"])
    @is_music_dj()
    async def playplaylist(self, ctx: commands.Context, *, query: str):
        """Play or queue a full YouTube or Spotify playlist/album (up to 50 tracks)."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        vc = await self._ensure_vc(ctx)
        if vc is None:
            return
        mq = self._get_queue(ctx.guild.id)

        tracks = await self._extract_playlist(query, limit=50)

        if not tracks:
            return await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "❌ Playlist Not Found",
                    "Couldn't load tracks from that YouTube/Spotify playlist.",
                )
            )

        for t in tracks:
            t["requester"] = ctx.author

        if vc.is_playing() or vc.is_paused():
            mq.queue.extend(tracks)
            return await ctx.send(
                embed=self._embed(
                    discord.Color.blurple(),
                    "📋 Playlist Queued",
                    f"Added **{len(tracks)}** track(s) to the queue (Total queued: **{len(mq.queue)}**).",
                )
            )

        first = None
        remaining = list(tracks)
        while remaining:
            candidate = remaining.pop(0)
            info = await self._extract(candidate.get("search") or candidate["webpage_url"])
            if info and "url" in info:
                candidate["url"] = info["url"]
                candidate["title"] = info.get("title", candidate["title"])
                candidate["artist"] = info.get("artist", "YouTube / Spotify Audio")
                candidate["duration"] = info.get("duration")
                candidate["thumbnail"] = info.get("thumbnail")
                candidate["webpage_url"] = info.get("webpage_url", candidate.get("webpage_url", ""))
                candidate["user_agent"] = (info.get("http_headers") or {}).get("User-Agent", "")
                first = candidate
                break

        if not first:
            return await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "❌ Playback Error",
                    "Could not extract playable audio from any track in that playlist.",
                )
            )

        mq.current = first
        mq.queue.extend(remaining)
        try:
            source = self._build_source(first, mq.volume, mq.audio_filter)
            vc.play(source, after=lambda err: self._on_track_end(ctx.guild.id, err))
        except Exception as e:
            log.error("Playlist playback initialization failed: %s", e)
            return await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "❌ Audio Error",
                    f"Could not initialize audio playback: `{e}`",
                )
            )

        await self._send_dashboard(ctx, mq, first, extra_note=f"🎶 Queued **{len(remaining)}** more track(s) from playlist.")

    @commands.hybrid_command(name="skip", aliases=["s"])
    @is_music_dj()
    async def skip(self, ctx: commands.Context):
        """Skip the current track."""
        vc = ctx.voice_client
        if vc and vc.is_playing():
            vc.stop()
            await ctx.send(embed=self._embed(discord.Color.orange(), "⏭️ Skipped", "Moving to the next track."))
        else:
            await ctx.send(embed=self._embed(discord.Color.red(), "❌ Nothing Playing", ""))

    @commands.hybrid_command(name="pause")
    @is_music_dj()
    async def pause(self, ctx: commands.Context):
        """Pause the current track."""
        vc = ctx.voice_client
        if vc and vc.is_playing():
            vc.pause()
            await ctx.send(embed=self._embed(discord.Color.gold(), "⏸️ Paused", ""))
        else:
            await ctx.send(embed=self._embed(discord.Color.red(), "❌ Nothing Playing", ""))

    @commands.hybrid_command(name="resume")
    @is_music_dj()
    async def resume(self, ctx: commands.Context):
        """Resume a paused track."""
        vc = ctx.voice_client
        if vc and vc.is_paused():
            vc.resume()
            await ctx.send(embed=self._embed(discord.Color.green(), "▶️ Resumed", ""))
        else:
            await ctx.send(embed=self._embed(discord.Color.red(), "❌ Nothing Paused", ""))

    @commands.hybrid_command(name="stop")
    @is_music_dj()
    async def stop(self, ctx: commands.Context):
        """Stop playback, clear the queue, and disconnect."""
        mq = self._get_queue(ctx.guild.id)
        mq.queue.clear()
        mq.current = None
        mq.loop = False
        vc = ctx.voice_client
        if vc:
            vc.stop()
            await vc.disconnect()
        await ctx.send(embed=self._embed(discord.Color.red(), "⏹️ Stopped", "Queue cleared and disconnected."))

    @commands.hybrid_command(name="queue", aliases=["q"])
    async def queue_cmd(self, ctx: commands.Context):
        """Show the current queue."""
        mq = self._get_queue(ctx.guild.id)
        lines = []
        if mq.current:
            lines.append(f"**Now Playing:** [{mq.current['title']}]({mq.current['webpage_url']})\n")
        if mq.queue:
            for i, t in enumerate(mq.queue[:15], 1):
                lines.append(f"`{i}.` [{t['title']}]({t['webpage_url']})")
        else:
            lines.append("Queue is empty.")
        await ctx.send(embed=self._embed(discord.Color.blurple(), "🎶 Music Queue", "\n".join(lines)))

    @commands.hybrid_command(name="loop")
    @is_music_dj()
    async def loop(self, ctx: commands.Context):
        """Toggle looping of the current track."""
        mq = self._get_queue(ctx.guild.id)
        mq.loop = not mq.loop
        state = "enabled 🔁" if mq.loop else "disabled"
        await ctx.send(embed=self._embed(discord.Color.blurple(), "Loop", f"Looping {state}."))

    @commands.hybrid_command(name="volume", aliases=["vol"])
    @is_music_dj()
    async def volume(self, ctx: commands.Context, level: int):
        """Set playback volume (0 – 100)."""
        if not 0 <= level <= 100:
            return await ctx.send("Volume must be between 0 and 100.")
        mq = self._get_queue(ctx.guild.id)
        mq.volume = level / 100
        vc = ctx.voice_client
        if vc and vc.source and isinstance(vc.source, discord.PCMVolumeTransformer):
            vc.source.volume = mq.volume
        await ctx.send(embed=self._embed(discord.Color.blurple(), "🔊 Volume", f"Set to **{level}%**."))

    # ── spotify lookup commands ───────────────────────────────────────────

    @commands.hybrid_group(name="spotify", invoke_without_command=True)
    async def spotify_group(self, ctx: commands.Context, *, query: Optional[str] = None):
        """Search Spotify / YouTube or inspect a Spotify link."""
        if not query:
            return await ctx.send("Usage: `!spotify search <song>`, `!spotify cover <spotify_url>`")
        await self.spotify_search(ctx, query=query)

    @spotify_group.command(name="search")
    async def spotify_search(self, ctx: commands.Context, *, query: str):
        """Search for a track via yt-dlp & return playable details."""
        info = await self._extract(query)
        if not info:
            return await ctx.send("No track found.")
        embed = self._embed(
            discord.Color.green(),
            f"🎧 {info.get('title', 'Track')}",
            f"**Link:** {info.get('webpage_url', 'N/A')}\nUse `!play {query}` in a VC to stream it.",
        )
        if info.get("thumbnail"):
            embed.set_thumbnail(url=info["thumbnail"])
        await ctx.send(embed=embed)

    @spotify_group.command(name="cover")
    async def spotify_cover(self, ctx: commands.Context, url: str):
        """Fetch cover art from a Spotify track/album link."""
        meta = await resolve_spotify_query(url)
        if not meta or not meta.get("thumbnail"):
            return await ctx.send("Could not fetch Spotify cover art for that URL.")
        embed = self._embed(discord.Color.green(), f"🖼️ {meta.get('title', 'Spotify Cover')}")
        embed.set_image(url=meta["thumbnail"])
        await ctx.send(embed=embed)

    async def _play_track_list(
        self,
        ctx: commands.Context,
        tracks: list[dict],
        label: str,
        default_filter: Optional[str] = None,
    ):
        """Queue and start playing a list of saved/library tracks."""
        vc = await self._ensure_vc(ctx)
        if vc is None:
            return
        mq = self._get_queue(ctx.guild.id)
        if default_filter and default_filter in AUDIO_FILTERS:
            mq.audio_filter = default_filter
        prepared = [
            {
                "title": t.get("title", "Unknown"),
                "search": t.get("search") or t.get("webpage_url") or t.get("title", ""),
                "webpage_url": t.get("webpage_url", ""),
                "requester": ctx.author,
            }
            for t in tracks
        ]
        if vc.is_playing() or vc.is_paused():
            mq.queue.extend(prepared)
            return await ctx.send(
                embed=self._embed(
                    discord.Color.blurple(),
                    f"📋 Queued {label}",
                    f"Added **{len(prepared)}** track(s) to the queue.",
                )
            )
        first = None
        remaining = list(prepared)
        while remaining:
            candidate = remaining.pop(0)
            info = await self._extract(candidate["search"])
            if info and "url" in info:
                candidate.update({
                    "url": info["url"],
                    "title": info.get("title", candidate["title"]),
                    "artist": info.get("artist", "YouTube / Spotify Audio"),
                    "duration": info.get("duration"),
                    "thumbnail": info.get("thumbnail"),
                    "webpage_url": info.get("webpage_url", candidate.get("webpage_url", "")),
                    "user_agent": (info.get("http_headers") or {}).get("User-Agent", ""),
                })
                first = candidate
                break
        if not first:
            return await ctx.send(embed=self._embed(discord.Color.red(), "❌ Playback Error", "Could not extract playable audio."))
        mq.current = first
        mq.queue.extend(remaining)
        source = self._build_source(first, mq.volume, mq.audio_filter)
        vc.play(source, after=lambda err: self._on_track_end(ctx.guild.id, err))
        await self._send_dashboard(ctx, mq, first, extra_note=f"🎶 Playing **{label}** ({len(remaining)} queued).")

    @commands.hybrid_group(name="savedplaylist", invoke_without_command=True)
    async def savedplaylist_group(self, ctx: commands.Context):
        """View or play your personal saved playlist."""
        await self.savedplaylist_list(ctx)

    @savedplaylist_group.command(name="list")
    async def savedplaylist_list(self, ctx: commands.Context):
        """List all tracks in your personal saved playlist."""
        doc = await music_playlists_col.find_one({"user_id": ctx.author.id})
        tracks = (doc or {}).get("tracks") or []
        if not tracks:
            return await ctx.send("Your saved playlist is empty. Click **🔖 Save** on any Now Playing card!")
        lines = "\n".join(f"`{i}.` {t['title']}" for i, t in enumerate(tracks[:20], 1))
        await ctx.send(embed=self._embed(discord.Color.from_rgb(139, 13, 26), f"📂 {ctx.author.display_name}'s Saved Playlist ({len(tracks)})", lines))

    @savedplaylist_group.command(name="play")
    @is_music_dj()
    async def savedplaylist_play(self, ctx: commands.Context):
        """Play all tracks from your personal saved playlist."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        doc = await music_playlists_col.find_one({"user_id": ctx.author.id})
        tracks = (doc or {}).get("tracks") or []
        if not tracks:
            return await ctx.send("Your saved playlist is empty. Click **🔖 Save** on any song first!")
        await self._play_track_list(ctx, tracks, f"{ctx.author.display_name}'s Saved Playlist")

    @commands.hybrid_group(name="libraries", invoke_without_command=True)
    async def libraries_group(self, ctx: commands.Context):
        """Browse curated bot playlists & libraries stored in the database."""
        await self.libraries_list(ctx)

    @libraries_group.command(name="list")
    async def libraries_list(self, ctx: commands.Context):
        """List all curated & imported music libraries in the database."""
        await seed_curated_libraries()
        libs = await curated_libraries_col.find({}).to_list(length=25)
        lines = [
            f"`{lib['slug']}` — **{lib['name']}** ({lib.get('category', 'Mix')}, {len(lib.get('tracks', []))} tracks)"
            for lib in libs
        ]
        embed = self._embed(
            discord.Color.from_rgb(139, 13, 26),
            "📚 Anushka Music Libraries",
            "\n".join(lines) or "No libraries found.",
        )
        embed.set_footer(text="Use /libraries play <slug> or /libraries import <slug> <playlist_url>")
        await ctx.send(embed=embed)

    @libraries_group.command(name="play")
    @is_music_dj()
    async def libraries_play(self, ctx: commands.Context, slug: str):
        """Play a curated or imported library from the database by slug."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        await seed_curated_libraries()
        lib = await curated_libraries_col.find_one({"slug": slug.strip().lower()})
        if not lib or not lib.get("tracks"):
            return await ctx.send(f"Library `{slug}` not found. Run `/libraries list` to see available slugs.")
        await self._play_track_list(ctx, lib["tracks"], lib["name"], default_filter=lib.get("default_filter"))

    @libraries_group.command(name="import")
    @is_music_dj()
    async def libraries_import(self, ctx: commands.Context, slug: str, url: str):
        """Grab any YouTube or Spotify playlist (e.g. from FlaviBot/other bots) into the database."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        tracks = await self._extract_playlist(url, limit=50)
        if not tracks:
            return await ctx.send("❌ Could not extract tracks from that playlist URL.")
        clean_slug = re.sub(r"[^a-z0-9-]", "-", slug.strip().lower()).strip("-") or "custom-library"
        await curated_libraries_col.update_one(
            {"slug": clean_slug},
            {
                "$set": {
                    "slug": clean_slug,
                    "name": slug.strip(),
                    "category": "Imported",
                    "source": url,
                    "tracks": tracks,
                }
            },
            upsert=True,
        )
        await ctx.send(
            embed=self._embed(
                discord.Color.green(),
                "✅ Library Imported",
                f"Saved **{len(tracks)}** track(s) into database library `{clean_slug}`.\nPlay anytime with `/libraries play {clean_slug}`.",
            )
        )


async def setup(bot: commands.Bot):
    await bot.add_cog(Music(bot))
