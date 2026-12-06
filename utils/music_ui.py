"""
utils/music_ui.py
-----------------
Interactive Discord Now Playing card renderer (Pillow), 14 FFmpeg audio
filters, Like / Star / Save playlist persistence, and curated library seeds.
"""
import io
import logging
import textwrap
import time
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Optional

import aiohttp
import discord
from PIL import Image, ImageDraw, ImageFont

from utils.db import (
    curated_libraries_col,
    music_likes_col,
    music_playlists_col,
    music_stars_col,
)

if TYPE_CHECKING:
    from cogs.music import Music

log = logging.getLogger("music_ui")

# ── 14 Audio Filters (matching FlaviBot-style selector) ────────────────────────
# key -> (label, emoji, description, ffmpeg -af chain)
AUDIO_FILTERS: dict[str, tuple[str, str, str, str]] = {
    "reset":       ("Reset",        "♻️", "Remove every active filter", ""),
    "bassboost":   ("Bass Boost",   "🔊", "Punchy, fuller low end", "bass=g=8:f=110:w=0.6"),
    "superbass":   ("Super Bass",   "💥", "Heavy sub-bass — turn the volume down first", "bass=g=15:f=85:w=0.5,acompressor"),
    "nightcore":   ("Nightcore",    "⚡", "Faster and higher pitched", "asetrate=48000*1.25,aresample=48000,atempo=1.0"),
    "vaporwave":   ("Vaporwave",    "🌴", "Slower and lower pitched", "asetrate=48000*0.85,aresample=48000,atempo=1.0"),
    "slowed":      ("Slowed",       "🌙", "Slowed down with a warm, rounded sound", "asetrate=48000*0.88,aresample=48000,lowpass=f=3200"),
    "lofi":        ("Lo-Fi",        "📻", "Muffled, cozy, study-beats feel", "lowpass=f=2400,highpass=f=180,acompressor"),
    "8d":          ("8D Audio",     "🎧", "Sound rotates around your head (use headphones)", "apulsator=hz=0.125"),
    "trebleboost": ("Treble Boost", "✨", "Brighter, crisper highs", "treble=g=8:f=4000:w=0.6"),
    "soft":        ("Soft",         "🍃", "Gentler, less harsh highs", "lowpass=f=5000,dynaudnorm"),
    "pop":         ("Pop",          "🎶", "Vocal-forward, tuned for pop", "equalizer=f=1000:width_type=o:width=2:g=4,equalizer=f=3000:width_type=o:width=2:g=3"),
    "karaoke":     ("Karaoke",      "🎤", "Tries to cut the vocals so you can sing along", "stereotools=mlev=0.015625"),
    "tremolo":     ("Tremolo",      "〰️", "Pulsing volume wobble", "tremolo=f=5.0:d=0.6"),
    "vibrato":     ("Vibrato",      "🎻", "Pitch wobble, like a shaky violin", "vibrato=f=6.5:d=0.5"),
}

# ── Curated Bot Libraries / Playlists seeded into MongoDB ──────────────────────
CURATED_LIBRARY_SEEDS: list[dict] = [
    {
        "slug": "punjabi-hits",
        "name": "Punjabi & Desi Bangers",
        "category": "Party / Bass",
        "default_filter": "bassboost",
        "tracks": [
            {"title": "8 Parche - Baani Sandhu", "search": "8 Parche Baani Sandhu audio"},
            {"title": "Brown Munde - AP Dhillon", "search": "Brown Munde AP Dhillon audio"},
            {"title": "Excuses - AP Dhillon", "search": "Excuses AP Dhillon audio"},
            {"title": "295 - Sidhu Moose Wala", "search": "295 Sidhu Moose Wala audio"},
            {"title": "Softly - Karan Aujla", "search": "Softly Karan Aujla audio"},
        ],
    },
    {
        "slug": "bollywood-chill",
        "name": "Bollywood Chill & Romance",
        "category": "Slowed / Soft",
        "default_filter": "slowed",
        "tracks": [
            {"title": "Kesariya - Arijit Singh", "search": "Kesariya Arijit Singh audio"},
            {"title": "Tum Hi Ho - Arijit Singh", "search": "Tum Hi Ho Arijit Singh audio"},
            {"title": "Apna Bana Le - Arijit Singh", "search": "Apna Bana Le Arijit Singh audio"},
            {"title": "Raataan Lambiyan - Jubin Nautiyal", "search": "Raataan Lambiyan audio"},
            {"title": "Tera Ban Jaunga - Kabir Singh", "search": "Tera Ban Jaunga audio"},
        ],
    },
    {
        "slug": "lofi-study",
        "name": "Lo-Fi Study Beats",
        "category": "Lo-Fi",
        "default_filter": "lofi",
        "tracks": [
            {"title": "Lofi Hip Hop Radio - Chill Beats", "search": "lofi hip hop chill study beats"},
            {"title": "Snowfall - Oneheart", "search": "Oneheart snowfall audio"},
            {"title": "Aesthetic Lofi Rain Beats", "search": "lofi rain aesthetic chill beats"},
            {"title": "Midnight Tokyo Lofi", "search": "midnight tokyo lofi chill"},
        ],
    },
    {
        "slug": "global-pop",
        "name": "Global Pop & Classics",
        "category": "Pop",
        "default_filter": "pop",
        "tracks": [
            {"title": "Blinding Lights - The Weeknd", "search": "Blinding Lights The Weeknd audio"},
            {"title": "Starboy - The Weeknd", "search": "Starboy The Weeknd audio"},
            {"title": "Levitating - Dua Lipa", "search": "Levitating Dua Lipa audio"},
            {"title": "Never Gonna Give You Up - Rick Astley", "search": "Never Gonna Give You Up Rick Astley audio"},
        ],
    },
    {
        "slug": "nightcore-energy",
        "name": "Nightcore & High Energy",
        "category": "Nightcore",
        "default_filter": "nightcore",
        "tracks": [
            {"title": "Faded - Alan Walker", "search": "Faded Alan Walker audio"},
            {"title": "Alone - Marshmello", "search": "Alone Marshmello audio"},
            {"title": "Rockefeller Street - Nightcore", "search": "Rockefeller Street Nightcore audio"},
            {"title": "On & On - Cartoon", "search": "Cartoon On and On audio"},
        ],
    },
    {
        "slug": "8d-spatial",
        "name": "8D Spatial & Sub-Bass",
        "category": "8D Audio",
        "default_filter": "8d",
        "tracks": [
            {"title": "Believer - Imagine Dragons", "search": "Believer Imagine Dragons audio"},
            {"title": "Sweater Weather - The Neighbourhood", "search": "Sweater Weather The Neighbourhood audio"},
            {"title": "After Dark - Mr. Kitty", "search": "After Dark Mr Kitty audio"},
            {"title": "Bones - Imagine Dragons", "search": "Bones Imagine Dragons audio"},
        ],
    },
]


async def seed_curated_libraries() -> int:
    """Ensure curated playlists/libraries exist in MongoDB."""
    count = 0
    for lib in CURATED_LIBRARY_SEEDS:
        await curated_libraries_col.update_one(
            {"slug": lib["slug"]},
            {"$setOnInsert": {**lib, "source": "Anushka Curated", "created_at": datetime.now(timezone.utc).isoformat()}},
            upsert=True,
        )
        count += 1
    return count


def format_duration(seconds: Optional[int]) -> str:
    if not seconds or seconds <= 0:
        return "LIVE"
    mins, secs = divmod(int(seconds), 60)
    hours, mins = divmod(mins, 60)
    if hours:
        return f"{hours}:{mins:02d}:{secs:02d}"
    return f"{mins}:{secs:02d}"


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        ["arialbd.ttf", "DejaVuSans-Bold.ttf", "seguiemj.ttf"]
        if bold
        else ["arial.ttf", "DejaVuSans.ttf", "segoeui.ttf"]
    )
    for name in candidates:
        try:
            return ImageFont.truetype(name, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


async def _fetch_thumbnail(url: Optional[str]) -> Optional[Image.Image]:
    if not url:
        return None
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(url, timeout=aiohttp.ClientTimeout(total=4)) as resp:
                if resp.status != 200:
                    return None
                raw = await resp.read()
        return Image.open(io.BytesIO(raw)).convert("RGBA")
    except Exception:
        return None


async def get_track_stats(track_key: str) -> tuple[int, int, int]:
    """Return (likes, stars, saves) counts for a track."""
    likes = await music_likes_col.count_documents({"track_key": track_key})
    stars = await music_stars_col.count_documents({"track_key": track_key})
    saves = await music_playlists_col.count_documents({"tracks.webpage_url": track_key})
    return likes, stars, saves


def _paste_rounded(
    canvas: Image.Image,
    img: Image.Image,
    box: tuple[int, int, int, int],
    radius: int,
):
    """Center-crop/resize `img` to `box=(x1, y1, x2, y2)` and paste with rounded corners."""
    x1, y1, x2, y2 = box
    bw, bh = x2 - x1, y2 - y1
    iw, ih = img.size
    scale = max(bw / max(iw, 1), bh / max(ih, 1))
    nw, nh = max(1, int(iw * scale)), max(1, int(ih * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    cx, cy = (nw - bw) // 2, (nh - bh) // 2
    cropped = resized.crop((cx, cy, cx + bw, cy + bh))
    mask = Image.new("L", (bw, bh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, bw - 1, bh - 1], radius=radius, fill=255)
    canvas.paste(cropped, (x1, y1), mask)


async def render_now_playing_card(
    track: dict,
    volume: float,
    active_filter: str = "reset",
    paused: bool = False,
    likes: int = 0,
    stars: int = 0,
    saves: int = 0,
    elapsed_sec: int = 0,
) -> io.BytesIO:
    """Render the sleek pill-banner Now Playing card matching the FlaviBot-style reference with live progress & stats."""
    width, height = 760, 196
    card = Image.new("RGBA", (width, height), (0, 0, 0, 0))

    # Fetch thumbnail once (with sleek fallback)
    thumb_img = await _fetch_thumbnail(track.get("thumbnail"))
    if thumb_img is None:
        thumb_img = Image.new("RGBA", (200, 200), (24, 58, 66, 255))
        td = ImageDraw.Draw(thumb_img)
        td.ellipse([36, 36, 164, 164], fill=(18, 22, 28, 255), outline=(147, 51, 234, 220), width=5)
        td.ellipse([86, 86, 114, 114], fill=(168, 85, 247, 255))

    # Sample dominant tint from thumbnail for ambient glow behind cover art
    sample = thumb_img.resize((1, 1), Image.Resampling.BILINEAR).getpixel((0, 0))
    sr, sg, sb = sample[0], sample[1], sample[2]

    # Ambient dark gradient pill background
    bg = Image.new("RGBA", (width, height), (16, 18, 24, 255))
    bg_draw = ImageDraw.Draw(bg)
    for x in range(width):
        t = x / width
        glow = max(0.0, 1.0 - abs(t - 0.22) * 2.2)
        r = int(16 + sr * 0.38 * glow)
        g = int(18 + sg * 0.38 * glow)
        b = int(24 + sb * 0.38 * glow)
        bg_draw.line([(x, 0), (x, height)], fill=(min(255, r), min(255, g), min(255, b), 255))

    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, width - 1, height - 1], radius=44, fill=255)
    card.paste(bg, (0, 0), mask)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([1, 1, width - 2, height - 2], radius=44, outline=(255, 255, 255, 32), width=2)

    # Left rounded-rectangle box for song cover art
    thumb_size = 148
    tx, ty = 24, (height - thumb_size) // 2
    _paste_rounded(card, thumb_img, (tx, ty, tx + thumb_size, ty + thumb_size), radius=28)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([tx, ty, tx + thumb_size, ty + thumb_size], radius=28, outline=(255, 255, 255, 45), width=2)

    f_title = _load_font(24, bold=True)
    f_artist = _load_font(16, bold=False)
    f_meta = _load_font(14, bold=True)

    title = (track.get("title") or "Unknown Track").strip()
    if len(title) > 36:
        title = title[:33] + "..."
    artist = (track.get("artist") or "YouTube / Spotify Audio").strip()
    if len(artist) > 40:
        artist = artist[:37] + "..."
    filter_label = AUDIO_FILTERS.get(active_filter, AUDIO_FILTERS["reset"])[0]
    total_sec = int(track.get("duration") or 0)
    clamped_elapsed = min(elapsed_sec, total_sec) if total_sec > 0 else elapsed_sec
    elapsed_str = format_duration(clamped_elapsed) if clamped_elapsed > 0 else "0:00"
    total_str = format_duration(total_sec)
    vol_pct = int(round(volume * 100))

    rx = tx + thumb_size + 26
    draw.text((rx, 36), title, font=f_title, fill=(246, 247, 250, 255))
    draw.text((rx, 68), artist, font=f_artist, fill=(200, 205, 216, 230))

    # Progress bar + real-time elapsed / total digits
    bar_y = 112
    bar_w = 190
    draw.rounded_rectangle([rx, bar_y, rx + bar_w, bar_y + 8], radius=4, fill=(72, 62, 78, 220))
    ratio = (clamped_elapsed / total_sec) if total_sec > 0 else 0.12
    fill_w = max(10, int(bar_w * max(0.04, min(1.0, ratio))))
    draw.rounded_rectangle([rx, bar_y, rx + fill_w, bar_y + 8], radius=4, fill=(168, 85, 247, 255))
    draw.text((rx + bar_w + 12, bar_y - 4), f"{elapsed_str}/{total_str}", font=f_meta, fill=(215, 220, 230, 235))

    # Volume bar + percentage
    vx = rx + bar_w + 116
    vol_w = 96
    draw.text((vx - 22, bar_y - 5), "🔊", font=f_meta, fill=(168, 85, 247, 255))
    draw.rounded_rectangle([vx, bar_y, vx + vol_w, bar_y + 8], radius=4, fill=(72, 62, 78, 220))
    draw.rounded_rectangle([vx, bar_y, vx + max(8, int(vol_w * volume)), bar_y + 8], radius=4, fill=(147, 51, 234, 255))
    draw.text((vx + vol_w + 10, bar_y - 4), f"{vol_pct}%", font=f_meta, fill=(215, 220, 230, 235))

    # Bottom synced row: Like, Star, Save, and active Filter/Status pill
    py = 144
    draw.rounded_rectangle([rx, py, rx + 260, py + 30], radius=15, fill=(255, 255, 255, 20), outline=(255, 255, 255, 38), width=1)
    draw.text((rx + 14, py + 7), f"♥ {likes}   |   ★ {stars}   |   🔖 {saves}", font=f_meta, fill=(240, 225, 232, 245))

    status_txt = "PAUSED" if paused else f"🎛️ {filter_label}"
    draw.rounded_rectangle([rx + 274, py, width - 28, py + 30], radius=15, fill=(255, 255, 255, 20), outline=(255, 255, 255, 38), width=1)
    draw.text((rx + 288, py + 7), status_txt[:22], font=f_meta, fill=(216, 180, 254, 245))

    buf = io.BytesIO()
    card.save(buf, format="PNG")
    buf.seek(0)
    return buf


class FilterSelect(discord.ui.Select):
    def __init__(self, active_filter: str = "reset"):
        options = [
            discord.SelectOption(
                label=label,
                value=key,
                emoji=emoji,
                description=desc[:100],
                default=(key == active_filter),
            )
            for key, (label, emoji, desc, _) in AUDIO_FILTERS.items()
        ]
        super().__init__(
            placeholder="Select Filters",
            min_values=1,
            max_values=1,
            options=options,
            row=0,
        )

    async def callback(self, interaction: discord.Interaction):
        view: MusicDashboardView = self.view  # type: ignore
        selected = self.values[0]
        await view.cog.apply_filter_from_ui(interaction, selected, view)


class MusicDashboardView(discord.ui.View):
    """Interactive Discord Music Dashboard matching FlaviBot + Like/Star/Save controls."""

    def __init__(self, cog: "Music", guild_id: int, track: dict, active_filter: str = "reset", paused: bool = False):
        super().__init__(timeout=900)
        self.cog = cog
        self.guild_id = guild_id
        self.track = track
        mq = cog._get_queue(guild_id)

        self.add_item(FilterSelect(active_filter=active_filter))
        self.pause_btn.label = "Resume" if paused else "Pause"
        self.loop_btn.style = discord.ButtonStyle.primary if mq.loop else discord.ButtonStyle.secondary
        self.autoplay_btn.style = discord.ButtonStyle.success if mq.autoplay else discord.ButtonStyle.secondary

    async def _refresh_card(self, interaction: discord.Interaction):
        if not interaction.response.is_done():
            await interaction.response.defer()
        mq = self.cog._get_queue(self.guild_id)
        vc = interaction.guild.voice_client if interaction.guild else None
        paused = bool(vc and vc.is_paused())
        track = mq.current or self.track
        tkey = track.get("webpage_url") or track.get("title", "")
        likes, stars, saves = await get_track_stats(tkey)
        buf = await render_now_playing_card(
            track,
            volume=mq.volume,
            active_filter=mq.audio_filter,
            paused=paused,
            likes=likes,
            stars=stars,
            saves=saves,
            elapsed_sec=mq.get_elapsed(),
        )
        new_view = MusicDashboardView(self.cog, self.guild_id, track, active_filter=mq.audio_filter, paused=paused)
        fname = f"now_playing_{int(time.monotonic() * 1000)}.png"
        file = discord.File(buf, filename=fname)
        if interaction.message:
            mq.dashboard_message = interaction.message
            await interaction.message.edit(attachments=[file], view=new_view)
        else:
            await interaction.edit_original_response(attachments=[file], view=new_view)

    @discord.ui.button(label="Pause", style=discord.ButtonStyle.secondary, row=1)
    async def pause_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        vc = interaction.guild.voice_client if interaction.guild else None
        if not vc:
            return await interaction.response.send_message("Not connected to VC.", ephemeral=True)
        mq = self.cog._get_queue(self.guild_id)
        if vc.is_playing():
            vc.pause()
            mq.mark_paused()
        elif vc.is_paused():
            vc.resume()
            mq.mark_resumed()
        await self._refresh_card(interaction)

    @discord.ui.button(label="Skip", style=discord.ButtonStyle.secondary, row=1)
    async def skip_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        vc = interaction.guild.voice_client if interaction.guild else None
        if vc and (vc.is_playing() or vc.is_paused()):
            vc.stop()
            await interaction.response.send_message("⏭️ Skipped to the next track.", ephemeral=True)
        else:
            await interaction.response.send_message("Nothing is playing right now.", ephemeral=True)

    @discord.ui.button(label="Stop", style=discord.ButtonStyle.danger, row=1)
    async def stop_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        mq = self.cog._get_queue(self.guild_id)
        mq.queue.clear()
        mq.current = None
        mq.loop = False
        mq.autoplay = False
        vc = interaction.guild.voice_client if interaction.guild else None
        if vc:
            vc.stop()
            await vc.disconnect()
        await interaction.response.send_message("⏹️ Stopped playback and disconnected.", ephemeral=True)

    @discord.ui.button(label="Loop", style=discord.ButtonStyle.secondary, row=1)
    async def loop_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        mq = self.cog._get_queue(self.guild_id)
        mq.loop = not mq.loop
        await self._refresh_card(interaction)

    @discord.ui.button(label="Shuffle", style=discord.ButtonStyle.secondary, row=1)
    async def shuffle_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        import random
        mq = self.cog._get_queue(self.guild_id)
        if len(mq.queue) > 1:
            random.shuffle(mq.queue)
            await interaction.response.send_message(f"🔀 Shuffled **{len(mq.queue)}** queued track(s).", ephemeral=True)
        else:
            await interaction.response.send_message("Queue needs at least 2 tracks to shuffle.", ephemeral=True)

    @discord.ui.button(label="Autoplay", style=discord.ButtonStyle.secondary, row=2)
    async def autoplay_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        mq = self.cog._get_queue(self.guild_id)
        mq.autoplay = not mq.autoplay
        await self._refresh_card(interaction)

    @discord.ui.button(label="Like", emoji="❤️", style=discord.ButtonStyle.secondary, row=2)
    async def like_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        tkey = self.track.get("webpage_url") or self.track.get("title", "")
        existing = await music_likes_col.find_one({"user_id": interaction.user.id, "track_key": tkey})
        if existing:
            await music_likes_col.delete_one({"_id": existing["_id"]})
        else:
            await music_likes_col.insert_one({
                "user_id": interaction.user.id,
                "track_key": tkey,
                "title": self.track.get("title", "Unknown"),
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        await self._refresh_card(interaction)

    @discord.ui.button(label="Star", emoji="⭐", style=discord.ButtonStyle.secondary, row=2)
    async def star_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        tkey = self.track.get("webpage_url") or self.track.get("title", "")
        existing = await music_stars_col.find_one({"user_id": interaction.user.id, "track_key": tkey})
        if existing:
            await music_stars_col.delete_one({"_id": existing["_id"]})
        else:
            await music_stars_col.insert_one({
                "user_id": interaction.user.id,
                "track_key": tkey,
                "title": self.track.get("title", "Unknown"),
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        await self._refresh_card(interaction)

    @discord.ui.button(label="Save", emoji="🔖", style=discord.ButtonStyle.primary, row=2)
    async def save_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        tkey = self.track.get("webpage_url") or self.track.get("title", "")
        entry = {
            "title": self.track.get("title", "Unknown"),
            "webpage_url": tkey,
            "search": tkey or self.track.get("title", ""),
        }
        await music_playlists_col.update_one(
            {"user_id": interaction.user.id},
            {"$addToSet": {"tracks": entry}, "$setOnInsert": {"name": f"{interaction.user.display_name}'s Saved Playlist"}},
            upsert=True,
        )
        await self._refresh_card(interaction)

    @discord.ui.button(label="My Playlist", emoji="📂", style=discord.ButtonStyle.secondary, row=2)
    async def my_playlist_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        doc = await music_playlists_col.find_one({"user_id": interaction.user.id})
        tracks = (doc or {}).get("tracks") or []
        if not tracks:
            return await interaction.response.send_message(
                "Your saved playlist is empty. Click **🔖 Save** on any song to add it!",
                ephemeral=True,
            )
        lines = "\n".join(f"`{i}.` {t['title']}" for i, t in enumerate(tracks[:15], 1))
        embed = discord.Embed(
            title=f"📂 {interaction.user.display_name}'s Saved Playlist ({len(tracks)})",
            description=lines,
            color=discord.Color.from_rgb(139, 13, 26),
        )
        embed.set_footer(text="Use /savedplaylist play to play all your saved songs!")
        await interaction.response.send_message(embed=embed, ephemeral=True)

    @discord.ui.button(label="Vol -", emoji="🔉", style=discord.ButtonStyle.secondary, row=3)
    async def vol_down_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        mq = self.cog._get_queue(self.guild_id)
        mq.volume = max(0.0, round(mq.volume - 0.15, 2))
        vc = interaction.guild.voice_client if interaction.guild else None
        if vc and vc.source and isinstance(vc.source, discord.PCMVolumeTransformer):
            vc.source.volume = mq.volume
        await self._refresh_card(interaction)

    @discord.ui.button(label="Vol +", emoji="🔊", style=discord.ButtonStyle.secondary, row=3)
    async def vol_up_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        mq = self.cog._get_queue(self.guild_id)
        mq.volume = min(1.0, round(mq.volume + 0.15, 2))
        vc = interaction.guild.voice_client if interaction.guild else None
        if vc and vc.source and isinstance(vc.source, discord.PCMVolumeTransformer):
            vc.source.volume = mq.volume
        await self._refresh_card(interaction)
