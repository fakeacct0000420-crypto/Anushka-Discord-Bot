"""
cogs/music.py
-------------
Music / DJ commands gated behind the music role stored in MongoDB.
Supports BOTH YouTube (URLs & search) and Spotify (track/album/playlist links)
by resolving Spotify metadata and streaming via yt-dlp + FFmpeg.
"""
import asyncio
import logging
import re
import shutil
from typing import Optional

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

apply_dave_patch()

log = logging.getLogger("music")
FFMPEG_EXE = shutil.which("ffmpeg") or (imageio_ffmpeg.get_ffmpeg_exe() if imageio_ffmpeg else "ffmpeg")

SPOTIFY_RE = re.compile(r"https?://open\.spotify\.com/(track|album|playlist)/([A-Za-z0-9]+)")

YDL_OPTS = {
    "format": "bestaudio/best",
    "noplaylist": True,
    "quiet": True,
    "default_search": "ytsearch",
    "source_address": "0.0.0.0",
}

FFMPEG_BEFORE_BASE = (
    "-reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 5 "
    "-reconnect_on_network_error 1 -reconnect_on_http_error 4xx,5xx"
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
        self.volume: float = 0.8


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


class Music(commands.Cog):
    """Music commands for DJs and music-enabled members (YouTube + Spotify)."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot
        self._queues: dict[int, MusicQueue] = {}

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
        with yt_dlp.YoutubeDL(YDL_OPTS) as ydl:
            try:
                info = await loop.run_in_executor(None, lambda: ydl.extract_info(search_term, download=False))
            except yt_dlp.utils.DownloadError:
                return None
        if not info:
            return None
        if "entries" in info and info["entries"]:
            info = info["entries"][0]
        if sp_meta and sp_meta.get("thumbnail"):
            info.setdefault("thumbnail", sp_meta["thumbnail"])
        return info

    @staticmethod
    def _build_source(track: dict, volume: float) -> discord.PCMVolumeTransformer:
        """Create an FFmpeg PCM audio source wrapped with volume control."""
        before = FFMPEG_BEFORE_BASE
        ua = track.get("user_agent")
        if ua:
            safe_ua = ua.replace('"', "")
            before = f'{before} -user_agent "{safe_ua}"'
        raw = discord.FFmpegPCMAudio(
            track["url"],
            executable=FFMPEG_EXE,
            before_options=before,
            options=FFMPEG_OPTS["options"],
        )
        return discord.PCMVolumeTransformer(raw, volume=volume)

    def _on_track_end(self, guild_id: int, error: Optional[Exception]):
        if error:
            log.error("Voice playback error in guild %s: %s", guild_id, error)
        self.bot.loop.call_soon_threadsafe(self._play_next, guild_id)

    def _play_next(self, guild_id: int):
        """Called when the current track ends; play the next or stop."""
        mq = self._get_queue(guild_id)
        if mq.loop and mq.current:
            mq.queue.insert(0, mq.current)
        if not mq.queue:
            mq.current = None
            return
        if not mq.voice_client or not mq.voice_client.is_connected():
            mq.current = None
            return
        track = mq.queue.pop(0)
        mq.current = track
        try:
            source = self._build_source(track, mq.volume)
            mq.voice_client.play(source, after=lambda err: self._on_track_end(guild_id, err))
        except Exception as exc:
            log.error("Failed to start next track in guild %s: %s", guild_id, exc)
            self._play_next(guild_id)

    # ── playback commands ─────────────────────────────────────────────────

    @commands.hybrid_command(name="play", aliases=["p"])
    @is_music_dj()
    async def play(self, ctx: commands.Context, *, query: str):
        """Play a song from YouTube or Spotify (URL or search terms)."""
        if not ctx.author.voice:
            return await ctx.send(embed=self._embed(discord.Color.red(), "❌ Not in VC", "Join a voice channel first."))

        target_channel = ctx.author.voice.channel
        perms = target_channel.permissions_for(ctx.guild.me)
        if not perms.connect or not perms.speak:
            return await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "❌ Missing Voice Permissions",
                    f"I need **Connect** and **Speak** permissions in {target_channel.mention}.",
                )
            )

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

        async with ctx.typing():
            info = await self._extract(query)

        if not info or "url" not in info:
            return await ctx.send(embed=self._embed(discord.Color.red(), "❌ Not Found", "Couldn't find anything for that query."))

        track = {
            "title": info.get("title", "Unknown"),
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
                source = self._build_source(track, mq.volume)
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
            await ctx.send(
                embed=self._embed(
                    discord.Color.green(),
                    "🎵 Now Playing",
                    f"[{track['title']}]({track['webpage_url']})\nRequested by {ctx.author.mention}",
                )
            )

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


async def setup(bot: commands.Bot):
    await bot.add_cog(Music(bot))
