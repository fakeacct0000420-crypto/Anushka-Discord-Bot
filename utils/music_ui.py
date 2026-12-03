"""
utils/music_ui.py
-----------------
Interactive Discord Now Playing card renderer (Pillow), 14 FFmpeg audio
filters, Like / Star / Save playlist persistence, and curated library seeds.
"""
import io
import logging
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
) -> io.BytesIO:
    """Render a 16:9 (960x540) Bento-style Now Playing card matching the reference layout."""
    width, height = 960, 540  # exact 16:9 ratio
    pink = (255, 31, 143, 255)
    dark_text = (28, 28, 34, 255)
    muted_text = (115, 118, 128, 255)
    panel_bg = (240, 237, 233, 255)

    card = Image.new("RGBA", (width, height), (247, 245, 242, 255))
    draw = ImageDraw.Draw(card)

    # Outer subtle border
    draw.rounded_rectangle([4, 4, width - 5, height - 5], radius=28, fill=(247, 245, 242, 255), outline=(224, 220, 215, 255), width=2)

    # Fetch thumbnail once (with sleek fallback)
    thumb_img = await _fetch_thumbnail(track.get("thumbnail"))
    if thumb_img is None:
        thumb_img = Image.new("RGBA", (540, 540), (34, 30, 38, 255))
        td = ImageDraw.Draw(thumb_img)
        td.ellipse([110, 110, 430, 430], fill=(22, 20, 26, 255), outline=pink, width=6)
        td.ellipse([230, 230, 310, 310], fill=pink)

    f_hero = _load_font(28, bold=True)
    f_title = _load_font(20, bold=True)
    f_sub = _load_font(15, bold=False)
    f_pill = _load_font(13, bold=True)
    f_big_num = _load_font(30, bold=True)

    title = (track.get("title") or "Unknown Track").strip()
    short_title = title[:24] + "..." if len(title) > 27 else title
    artist = (track.get("artist") or "YouTube / Spotify Audio").strip()
    short_artist = artist[:26] + "..." if len(artist) > 29 else artist
    filter_label = AUDIO_FILTERS.get(active_filter, AUDIO_FILTERS["reset"])[0]
    dur_str = format_duration(track.get("duration"))
    vol_pct = int(round(volume * 100))

    # ── LEFT COLUMN (x: 24..232) ───────────────────────────────────────────
    # Top tags (like Hometown / Singer / Idol / J-Pop pills)
    draw.text((26, 26), "Now Playing", font=f_title, fill=dark_text)
    draw.text((26, 52), short_artist[:22], font=f_sub, fill=muted_text)

    tags = [filter_label[:10], f"Vol {vol_pct}%", "Paused" if paused else "Live"]
    tx = 26
    for tg in tags:
        tw = max(56, len(tg) * 8 + 18)
        draw.rounded_rectangle([tx, 82, tx + tw, 106], radius=12, fill=panel_bg, outline=(215, 210, 205, 255), width=1)
        draw.text((tx + 9, 87), tg, font=f_pill, fill=dark_text)
        tx += tw + 6

    # Mini player card with dark/thumbnail rectangle box (x: 26..228, y: 124..372)
    draw.rounded_rectangle([24, 122, 230, 372], radius=22, fill=panel_bg, outline=(225, 221, 216, 255), width=1)
    # Three dots top-right of mini player
    for dx in (200, 209, 218):
        draw.ellipse([dx, 134, dx + 4, 138], fill=muted_text)

    # Dark rounded-rectangle media box displaying the song thumbnail
    _paste_rounded(card, thumb_img, (38, 148, 216, 294), radius=18)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([38, 148, 216, 294], radius=18, outline=(45, 45, 52, 180), width=2)

    # Slider bar + media controls inside mini player
    draw.line([(46, 314), (208, 314)], fill=(190, 186, 182, 255), width=3)
    prog_x = 92 if not paused else 62
    draw.line([(46, 314), (prog_x, 314)], fill=pink, width=3)
    draw.ellipse([prog_x - 5, 309, prog_x + 5, 319], fill=dark_text)
    draw.text((78, 332), "<<   >   >>" if paused else "<<   ||   >>", font=f_title, fill=dark_text)

    # Bottom-left duration & pink circle clock/status accent
    draw.text((26, 392), "Duration", font=f_sub, fill=muted_text)
    draw.text((26, 414), dur_str, font=f_big_num, fill=dark_text)
    draw.text((26, 454), f"0:00 / {dur_str}", font=f_sub, fill=muted_text)
    draw.ellipse([168, 418, 224, 474], fill=pink)
    draw.text((186, 436), "♪", font=f_title, fill=(255, 255, 255, 255))

    # ── CENTER HERO COVER ART (x: 248..712, y: 24..516) ────────────────────
    hero_box = (248, 24, 712, 516)
    _paste_rounded(card, thumb_img, hero_box, radius=32)
    draw = ImageDraw.Draw(card)

    # Top notch tabs (<< Queue | Stats pill | Next >>)
    draw.rounded_rectangle([264, 14, 354, 42], radius=14, fill=(247, 245, 242, 245))
    draw.text((276, 21), "<< Queue", font=f_pill, fill=dark_text)

    draw.rounded_rectangle([396, 14, 564, 46], radius=16, fill=(247, 245, 242, 245))
    draw.text((414, 23), f"♥ {likes}   ★ {stars}   🔖 {saves}", font=f_pill, fill=dark_text)

    draw.rounded_rectangle([606, 14, 696, 42], radius=14, fill=(247, 245, 242, 245))
    draw.text((620, 21), "Next >>", font=f_pill, fill=dark_text)

    # Bottom frosted glass overlay box inside Hero (x: 270..590, y: 348..494)
    glass = Image.new("RGBA", (320, 146), (25, 22, 28, 175))
    gmask = Image.new("L", (320, 146), 0)
    ImageDraw.Draw(gmask).rounded_rectangle([0, 0, 319, 145], radius=24, fill=255)
    card.paste(glass, (270, 348), gmask)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([270, 348, 590, 494], radius=24, outline=(255, 255, 255, 90), width=1)

    draw.text((288, 366), short_title, font=f_hero, fill=(255, 255, 255, 255))
    draw.text((288, 402), short_artist, font=f_sub, fill=(225, 225, 232, 240))

    # White Like | Star | Save pill inside glass box
    draw.rounded_rectangle([288, 442, 540, 476], radius=17, fill=(247, 245, 242, 245))
    draw.text((306, 452), f"♥ {likes}   |   ★ {stars}   |   🔖 {saves}", font=f_pill, fill=dark_text)

    # Pink action circle next to glass box
    draw.ellipse([612, 396, 668, 452], fill=pink)
    draw.text((629, 412), "★", font=f_title, fill=(255, 255, 255, 255))

    # ── RIGHT COLUMN (x: 730..936) ─────────────────────────────────────────
    # Top-right track info card
    draw.rounded_rectangle([730, 24, 936, 290], radius=22, fill=panel_bg, outline=(225, 221, 216, 255), width=1)
    draw.ellipse([748, 42, 782, 76], fill=dark_text)
    draw.text((761, 49), "i", font=f_title, fill=(255, 255, 255, 255))

    draw.text((748, 94), "Track", font=f_pill, fill=muted_text)
    draw.rounded_rectangle([748, 114, 918, 142], radius=14, fill=(255, 255, 255, 255), outline=(215, 210, 205, 255), width=1)
    draw.text((758, 121), short_title[:20], font=f_pill, fill=dark_text)

    draw.text((748, 156), "Filter", font=f_pill, fill=muted_text)
    draw.rounded_rectangle([748, 176, 918, 204], radius=14, fill=(255, 255, 255, 255), outline=(215, 210, 205, 255), width=1)
    draw.text((758, 183), filter_label, font=f_pill, fill=dark_text)

    draw.text((748, 222), "Volume", font=f_sub, fill=muted_text)
    draw.text((748, 244), f"{vol_pct}%", font=f_big_num, fill=dark_text)

    # Bottom-right circular Media preview
    draw.text((734, 312), "Media", font=f_title, fill=dark_text)
    draw.text((870, 314), "<<  >>", font=f_pill, fill=muted_text)

    circ_size = 156
    cx, cy = 755, 348
    circ_thumb = thumb_img.resize((circ_size, circ_size), Image.Resampling.LANCZOS)
    cmask = Image.new("L", (circ_size, circ_size), 0)
    ImageDraw.Draw(cmask).ellipse([0, 0, circ_size - 1, circ_size - 1], fill=255)
    card.paste(circ_thumb, (cx, cy), cmask)
    draw = ImageDraw.Draw(card)
    draw.ellipse([cx, cy, cx + circ_size, cy + circ_size], outline=(220, 216, 210, 255), width=3)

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
        self.add_item(
            discord.ui.Button(
                label="Open Live UI",
                emoji="🎛️",
                style=discord.ButtonStyle.link,
                url="https://anushka-discord-bot.vercel.app/#music",
                row=3,
            )
        )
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
        )
        new_view = MusicDashboardView(self.cog, self.guild_id, track, active_filter=mq.audio_filter, paused=paused)
        file = discord.File(buf, filename="now_playing.png")
        if interaction.message:
            await interaction.message.edit(attachments=[file], view=new_view)
        else:
            await interaction.edit_original_response(attachments=[file], view=new_view)

    @discord.ui.button(label="Pause", style=discord.ButtonStyle.secondary, row=1)
    async def pause_btn(self, interaction: discord.Interaction, button: discord.ui.Button):
        vc = interaction.guild.voice_client if interaction.guild else None
        if not vc:
            return await interaction.response.send_message("Not connected to VC.", ephemeral=True)
        if vc.is_playing():
            vc.pause()
        elif vc.is_paused():
            vc.resume()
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
