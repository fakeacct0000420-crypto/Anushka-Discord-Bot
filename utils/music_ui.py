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
    """Render a 16:9 (960x540) AnushkaBot4 dark-luxury Now Playing card matching the live web UI."""
    width, height = 960, 540  # exact 16:9 ratio
    bg_dark = (11, 10, 9, 255)
    sidebar_bg = (14, 12, 11, 255)
    panel_bg = (24, 21, 19, 255)
    peach = (232, 196, 168, 255)
    text_main = (245, 239, 234, 255)
    text_muted = (154, 144, 136, 255)

    card = Image.new("RGBA", (width, height), bg_dark)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([2, 2, width - 3, height - 3], radius=24, fill=bg_dark, outline=(42, 35, 30, 255), width=2)

    # Fetch thumbnail once (with sleek fallback)
    thumb_img = await _fetch_thumbnail(track.get("thumbnail"))
    if thumb_img is None:
        thumb_img = Image.new("RGBA", (540, 540), (34, 28, 25, 255))
        td = ImageDraw.Draw(thumb_img)
        td.ellipse([110, 110, 430, 430], fill=(20, 17, 16, 255), outline=peach, width=6)
        td.ellipse([230, 230, 310, 310], fill=peach)

    f_brand = _load_font(15, bold=True)
    f_hero = _load_font(30, bold=True)
    f_title = _load_font(18, bold=True)
    f_sub = _load_font(14, bold=False)
    f_pill = _load_font(12, bold=True)

    title = (track.get("title") or "Unknown Track").strip()
    short_title = title[:26] + "..." if len(title) > 29 else title
    artist = (track.get("artist") or "YouTube / Spotify Audio").strip()
    short_artist = artist[:30] + "..." if len(artist) > 33 else artist
    filter_label = AUDIO_FILTERS.get(active_filter, AUDIO_FILTERS["reset"])[0]
    dur_str = format_duration(track.get("duration"))
    vol_pct = int(round(volume * 100))

    # ── LEFT SIDEBAR (x: 4..186) ───────────────────────────────────────────
    draw.rounded_rectangle([4, 4, 186, height - 5], radius=22, fill=sidebar_bg)
    draw.line([(186, 16), (186, height - 16)], fill=(38, 33, 29, 255), width=1)
    draw.text((20, 24), "✦ AnushkaBot4", font=f_brand, fill=text_main)

    nav_items = ["Home", "Search", "Your Library", "Liked Songs", "Starred", "Saved Playlists"]
    ny = 64
    for idx, label in enumerate(nav_items):
        if idx == 0:
            draw.rounded_rectangle([14, ny - 4, 174, ny + 22], radius=10, fill=(42, 31, 25, 255))
            draw.text((24, ny), label, font=f_sub, fill=text_main)
        else:
            draw.text((24, ny), label, font=f_sub, fill=text_muted)
        ny += 30

    draw.text((20, 266), "YOUR PLAYLISTS", font=f_pill, fill=(115, 106, 99, 255))
    for py_idx, pname in enumerate(["Punjabi Bangers", "Bollywood Chill", "Lo-Fi Study", "Global Pop"]):
        py = 290 + py_idx * 34
        draw.rounded_rectangle([18, py, 42, py + 24], radius=6, fill=(48, 38, 32, 255))
        draw.text((50, py + 4), pname, font=f_pill, fill=(184, 175, 168, 255))

    draw.ellipse([18, height - 78, 26, height - 70], fill=(52, 211, 153, 255))
    draw.text((34, height - 81), "Live in VC", font=f_pill, fill=text_muted)

    # ── TOP BAR (x: 204..936, y: 18..50) ───────────────────────────────────
    draw.rounded_rectangle([206, 18, 520, 48], radius=15, fill=panel_bg, outline=(46, 40, 36, 255), width=1)
    draw.text((222, 26), "Search songs, artists, playlists...", font=f_pill, fill=text_muted)
    draw.rounded_rectangle([760, 18, 936, 48], radius=15, fill=panel_bg, outline=(46, 40, 36, 255), width=1)
    draw.text((776, 26), f"Filter: {filter_label[:14]}", font=f_pill, fill=peach)

    # ── HERO NOW PLAYING (x: 206..936, y: 66..238) ─────────────────────────
    _paste_rounded(card, thumb_img, (206, 68, 370, 232), radius=20)
    draw = ImageDraw.Draw(card)
    draw.rounded_rectangle([206, 68, 370, 232], radius=20, outline=(65, 55, 48, 255), width=2)

    draw.text((392, 74), "NOW PLAYING", font=f_pill, fill=(200, 178, 159, 255))
    draw.text((392, 96), short_title, font=f_hero, fill=text_main)
    draw.text((392, 134), short_artist, font=f_title, fill=(213, 195, 179, 255))

    # Action pills inside hero
    draw.rounded_rectangle([392, 176, 484, 208], radius=16, fill=peach)
    draw.text((414, 184), "Resume" if paused else "Playing", font=f_pill, fill=(20, 16, 14, 255))

    draw.rounded_rectangle([494, 176, 564, 208], radius=16, fill=panel_bg, outline=(58, 50, 44, 255), width=1)
    draw.text((508, 184), f"♥ {likes}", font=f_pill, fill=text_main)

    draw.rounded_rectangle([574, 176, 644, 208], radius=16, fill=panel_bg, outline=(58, 50, 44, 255), width=1)
    draw.text((588, 184), f"★ {stars}", font=f_pill, fill=text_main)

    draw.rounded_rectangle([654, 176, 738, 208], radius=16, fill=panel_bg, outline=(58, 50, 44, 255), width=1)
    draw.text((668, 184), f"Save {saves}", font=f_pill, fill=text_main)

    # Vinyl + equalizer on right
    draw.ellipse([800, 74, 916, 190], fill=(22, 19, 18, 255), outline=(58, 49, 43, 255), width=4)
    draw.ellipse([842, 116, 874, 148], fill=peach)
    for bi, bh in enumerate([16, 28, 20, 34, 24, 30, 18, 26, 22, 32]):
        bx = 796 + bi * 12
        draw.rounded_rectangle([bx, 228 - bh, bx + 6, 228], radius=3, fill=peach)

    # ── MADE FOR YOU ROW (y: 254..352) ─────────────────────────────────────
    draw.text((206, 252), "Made for you", font=f_title, fill=text_main)
    libs = [("Punjabi Hits", "Party / Bass"), ("Bollywood Chill", "Slowed"), ("Lo-Fi Study", "Lo-Fi"), ("Global Pop", "Pop"), ("8D Spatial", "8D Audio")]
    for li, (lname, lcat) in enumerate(libs):
        lx = 206 + li * 148
        draw.rounded_rectangle([lx, 280, lx + 136, 354], radius=14, fill=panel_bg, outline=(46, 40, 36, 255), width=1)
        _paste_rounded(card, thumb_img, (lx + 8, 288, lx + 44, 324), radius=8)
        draw = ImageDraw.Draw(card)
        draw.text((lx + 10, 330), lname[:15], font=f_pill, fill=text_main)
        draw.text((lx + 52, 294), lcat[:10], font=f_pill, fill=text_muted)

    # ── RECENTLY / UP NEXT (y: 368..466) ───────────────────────────────────
    draw.text((206, 368), "Now in Queue & Controls", font=f_title, fill=text_main)
    draw.rounded_rectangle([206, 396, 936, 464], radius=16, fill=panel_bg, outline=(44, 38, 34, 255), width=1)
    draw.text((224, 412), f"Active Track: {short_title} — {short_artist}", font=f_sub, fill=text_main)
    draw.text((224, 436), f"Audio Filter: {filter_label}   |   Volume: {vol_pct}%   |   Duration: {dur_str}", font=f_pill, fill=text_muted)

    # ── BOTTOM TRANSPORT BAR (y: 478..536) ─────────────────────────────────
    draw.rounded_rectangle([190, 478, width - 6, height - 6], radius=16, fill=(18, 16, 14, 255), outline=(44, 38, 34, 255), width=1)
    _paste_rounded(card, thumb_img, (206, 488, 244, 526), radius=8)
    draw = ImageDraw.Draw(card)
    draw.text((254, 492), short_title[:18], font=f_pill, fill=text_main)
    draw.text((254, 510), short_artist[:20], font=f_pill, fill=text_muted)

    draw.text((470, 498), "<<    ||    >>" if not paused else "<<    >    >>", font=f_title, fill=peach)

    # Progress & Volume bar
    draw.rounded_rectangle([630, 504, 770, 510], radius=3, fill=(52, 46, 42, 255))
    draw.rounded_rectangle([630, 504, 686, 510], radius=3, fill=peach)
    draw.text((778, 499), dur_str, font=f_pill, fill=text_muted)
    draw.text((846, 499), f"Vol {vol_pct}%", font=f_pill, fill=peach)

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
