"""
core.py
-------
Bot entry point.  Loads environment variables, initialises intents,
registers all cogs automatically, and starts the bot.

Usage:
  python core.py
"""
import os
import asyncio
from datetime import datetime, timezone
import logging
from pathlib import Path

import discord
from discord.ext import commands
from dotenv import load_dotenv
from aiohttp import web

from utils.db import servers_col

# ── environment ────────────────────────────────────────────────────────────────
load_dotenv()

TOKEN  = os.getenv("DISCORD_TOKEN")
PREFIX = os.getenv("PREFIX", "$")

if not TOKEN:
    raise RuntimeError("DISCORD_TOKEN is not set.  Copy .env.example → .env and fill it in.")

# ── logging ────────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger("core")

# ── intents ────────────────────────────────────────────────────────────────────
intents = discord.Intents.default()
intents.voice_states = True   # Required for music commands

# Privileged intents (only enable if turned ON in Discord Developer Portal)
if os.getenv("ENABLE_PRIVILEGED_INTENTS", "false").lower() == "true":
    intents.members         = True
    intents.message_content = True


# ── bot subclass ───────────────────────────────────────────────────────────────
class Codex(commands.Bot):
    def __init__(self, intents_override=None):
        proxy_url = (os.getenv("DISCORD_PROXY") or "").strip() or None
        super().__init__(
            command_prefix=commands.when_mentioned_or(PREFIX),
            intents=intents_override or intents,
            case_insensitive=True,
            help_command=None,          # Replaced by custom help below
            strip_after_prefix=True,
            proxy=proxy_url,
        )
        self._ready_at: float = 0.0

    async def setup_hook(self):
        """Load every .py file found in the cogs/ directory."""
        cogs_path = Path(__file__).parent / "cogs"
        for file in sorted(cogs_path.glob("*.py")):
            if file.stem.startswith("_"):
                continue  # skip __init__ etc.
            ext = f"cogs.{file.stem}"
            try:
                await self.load_extension(ext)
                log.info("Loaded cog: %s", ext)
            except Exception as exc:
                log.error("Failed to load cog %s: %s", ext, exc)
        try:
            synced = await self.tree.sync()
            log.info("Synced %d slash command(s)", len(synced))
        except Exception as exc:
            log.error("Failed to sync slash commands: %s", exc)

    async def _update_presence(self):
        await self.change_presence(
            activity=discord.Activity(
                type=discord.ActivityType.watching,
                name=f"{PREFIX}help | {len(self.guilds)} servers",
            )
        )

    async def _sync_guild(self, guild: discord.Guild, active: bool = True):
        now = datetime.now(timezone.utc)
        await servers_col.update_one(
            {"guild_id": guild.id},
            {
                "$set": {
                    "guild_id": guild.id,
                    "name": guild.name,
                    "member_count": guild.member_count or len(guild.members) or 0,
                    "active": active,
                    "updated_at": now,
                },
                "$setOnInsert": {"created_at": now},
            },
            upsert=True,
        )

    async def _sync_all_guilds(self):
        active_ids = set()
        for guild in self.guilds:
            active_ids.add(guild.id)
            try:
                await self._sync_guild(guild, active=True)
            except Exception as exc:
                log.warning("Failed to sync guild %s: %s", guild.id, exc)
        try:
            docs = await servers_col.find({"active": {"$ne": False}}).to_list(length=500)
            now = datetime.now(timezone.utc)
            for doc in docs:
                gid = doc.get("guild_id")
                if gid not in active_ids:
                    await servers_col.update_one(
                        {"guild_id": gid},
                        {"$set": {"active": False, "updated_at": now}},
                    )
        except Exception as exc:
            log.warning("Failed to reconcile removed guilds: %s", exc)

    async def on_ready(self):
        self._ready_at = asyncio.get_running_loop().time()
        log.info("Logged in as %s (%s)", self.user, self.user.id)
        await self._sync_all_guilds()
        await self._update_presence()
        log.info("Ready.  Serving %d guild(s).", len(self.guilds))

    async def on_guild_join(self, guild: discord.Guild):
        log.info("Joined guild: %s (%s) — total: %d", guild.name, guild.id, len(self.guilds))
        try:
            await self._sync_guild(guild, active=True)
        except Exception as exc:
            log.warning("Failed to sync joined guild %s: %s", guild.id, exc)
        await self._update_presence()

    async def on_guild_remove(self, guild: discord.Guild):
        log.info("Removed from guild: %s (%s) — total: %d", guild.name, guild.id, len(self.guilds))
        try:
            await self._sync_guild(guild, active=False)
        except Exception as exc:
            log.warning("Failed to mark removed guild %s: %s", guild.id, exc)
        await self._update_presence()

    async def on_member_join(self, member: discord.Member):
        try:
            await self._sync_guild(member.guild, active=True)
        except Exception as exc:
            log.warning("Failed member-join sync for guild %s: %s", member.guild.id, exc)

    async def on_member_remove(self, member: discord.Member):
        try:
            await self._sync_guild(member.guild, active=True)
        except Exception as exc:
            log.warning("Failed member-remove sync for guild %s: %s", member.guild.id, exc)

    @staticmethod
    async def _reply_error(ctx: commands.Context, msg: str):
        try:
            if ctx.interaction and ctx.interaction.response.is_done():
                await ctx.interaction.followup.send(msg, ephemeral=True)
            else:
                await ctx.send(msg)
        except Exception:
            pass

    async def on_command_error(self, ctx: commands.Context, error: Exception):
        """Global fallback error handler."""
        if isinstance(error, commands.CommandNotFound):
            return  # Silently ignore unknown commands
        if isinstance(error, commands.NoPrivateMessage):
            return await self._reply_error(ctx, "This command can only be used in a server.")
        if isinstance(error, commands.CommandOnCooldown):
            return await self._reply_error(ctx, f"⏳ Slow down! Try again in `{error.retry_after:.1f}s`.")
        if isinstance(error, commands.BotMissingPermissions):
            perms = ", ".join(error.missing_permissions)
            return await self._reply_error(ctx, f"❌ I'm missing permissions: `{perms}`")
        if isinstance(error, commands.CheckFailure):
            return await self._reply_error(ctx, "❌ You don't have the required permission or role for this command.")
        if isinstance(error, (commands.MissingRequiredArgument, commands.BadArgument)):
            return await self._reply_error(ctx, f"❌ {error}")
        orig = getattr(error, "original", error)
        if isinstance(orig, discord.HTTPException) and orig.status == 429:
            retry_hdr = orig.response.headers.get("Retry-After") if orig.response else None
            try:
                retry_s = float(retry_hdr) if retry_hdr else 0.0
            except ValueError:
                retry_s = 0.0
            log.warning("Discord REST 429 during %s (retry_after=%.1fs)", ctx.command, retry_s)
            if retry_s <= 5:
                await asyncio.sleep(max(1.0, retry_s))
                await self._reply_error(ctx, "⏳ Discord is temporarily rate-limiting requests right now. Please try again in a few seconds.")
            return
        # Unhandled – log it and answer the interaction/channel so Discord doesn't time out
        log.exception("Unhandled command error in %s: %s", ctx.command, error)
        await self._reply_error(ctx, "⚠️ Something went wrong running that command. Please try again in a moment.")


# ── custom help command ────────────────────────────────────────────────────────
@commands.command(name="help")
async def help_cmd(ctx: commands.Context, *, query: str = None):
    """Show available commands or detail on a specific command/cog."""
    bot: Codex = ctx.bot
    prefix = PREFIX

    if query:
        cmd = bot.get_command(query)
        if cmd:
            embed = discord.Embed(
                title=f"📖 {prefix}{cmd.qualified_name}",
                description=cmd.help or "No description.",
                color=discord.Color.blurple(),
            )
            if cmd.aliases:
                embed.add_field(name="Aliases", value=", ".join(f"`{a}`" for a in cmd.aliases))
            return await ctx.send(embed=embed)
        return await ctx.send(f"No command named `{query}` found.")

    # General help
    embed = discord.Embed(
        title="📖 Codex — Command Reference",
        description=f"Prefix: `{prefix}` — Use `{prefix}help <command>` for details on any command.",
        color=discord.Color.blurple(),
    )

    cog_order = ["Moderation", "AutoMod", "Music", "AntiNuke"]
    shown = set()

    for cog_name in cog_order:
        cog = bot.cogs.get(cog_name)
        if not cog:
            continue
        cmds = [c for c in cog.get_commands() if not c.hidden]
        if cmds:
            embed.add_field(
                name=f"{'🛡️' if 'Mod' in cog_name else '🎵' if 'Music' in cog_name else '🚨'} {cog_name}",
                value=" ".join(f"`{prefix}{c.name}`" for c in cmds),
                inline=False,
            )
            shown.add(cog_name)

    # Any other loaded cogs not in cog_order
    for cog_name, cog in bot.cogs.items():
        if cog_name in shown:
            continue
        cmds = [c for c in cog.get_commands() if not c.hidden]
        if cmds:
            embed.add_field(
                name=f"⚙️ {cog_name}",
                value=" ".join(f"`{prefix}{c.name}`" for c in cmds),
                inline=False,
            )

    embed.set_footer(text=f"Serving {len(bot.guilds)} server(s) | {len(bot.commands)} commands total")
    await ctx.send(embed=embed)


# ── optional health check + live music API server (Render, local web UI) ─────
async def start_health_server(bot_holder: dict):
    port_str = os.getenv("PORT", "10000")
    web_dashboard_url = os.getenv(
        "WEB_DASHBOARD_URL", "https://anushka-discord-bot-web.onrender.com"
    ).rstrip("/")
    try:
        port = int(port_str)
        import aiohttp

        @web.middleware
        async def cors_middleware(request, handler):
            if request.method == "OPTIONS":
                resp = web.Response(status=204)
            else:
                resp = await handler(request)
            resp.headers["Access-Control-Allow-Origin"] = "*"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
            return resp

        app = web.Application(middlewares=[cors_middleware])

        async def health_handler(request):
            b = bot_holder.get("bot")
            gw_ready = bool(b and b.is_ready() and not b.is_closed())
            latency_ms = round(b.latency * 1000) if (b and b.latency and b.latency == b.latency) else None
            return web.json_response({
                "status": "online" if gw_ready else "starting",
                "bot": "Anushka",
                "uptime": "active",
                "gatewayReady": gw_ready,
                "guilds": len(b.guilds) if b else 0,
                "latencyMs": latency_ms,
            })

        async def music_state_handler(request):
            b = bot_holder.get("bot")
            cog = b.get_cog("Music") if b else None
            if not cog:
                return web.json_response({"error": "Music cog not loaded"}, status=503)
            gid_q = request.query.get("guildId")
            gid = int(gid_q) if gid_q and gid_q.isdigit() else None
            return web.json_response(await cog.get_api_state(gid))

        async def music_action_handler(request):
            b = bot_holder.get("bot")
            cog = b.get_cog("Music") if b else None
            if not cog:
                return web.json_response({"error": "Music cog not loaded"}, status=503)
            try:
                payload = await request.json()
            except Exception:
                payload = {}
            return web.json_response(await cog.api_action(payload))

        async def proxy_web_handler(request):
            target = f"{web_dashboard_url}{request.path_qs}"
            try:
                body = await request.read() if request.can_read_body else None
                fwd_headers = {
                    k: v for k, v in request.headers.items()
                    if k.lower() not in ("host", "content-length", "connection", "accept-encoding")
                }
                async with aiohttp.ClientSession() as session:
                    async with session.request(
                        request.method,
                        target,
                        headers=fwd_headers,
                        data=body,
                        allow_redirects=False,
                        timeout=aiohttp.ClientTimeout(total=20),
                    ) as resp:
                        raw = await resp.read()
                        out_headers = {
                            k: v for k, v in resp.headers.items()
                            if k.lower() not in ("content-encoding", "transfer-encoding", "content-length", "connection")
                        }
                        return web.Response(status=resp.status, headers=out_headers, body=raw)
            except Exception:
                return web.HTTPFound(web_dashboard_url)

        app.router.add_get("/health", health_handler)
        app.router.add_get("/api/music/state", music_state_handler)
        app.router.add_post("/api/music/action", music_action_handler)
        app.router.add_route("*", "/{tail:.*}", proxy_web_handler)

        runner = web.AppRunner(app)
        await runner.setup()
        site = web.TCPSite(runner, "0.0.0.0", port)
        await site.start()
        log.info("Cloud health & Music API server listening on port %d", port)

        if os.getenv("RENDER") or os.getenv("RENDER_EXTERNAL_URL"):
            bot_self_url = os.getenv(
                "RENDER_EXTERNAL_URL", "https://anushka-discord-bot-zk5j.onrender.com"
            ).rstrip("/")

            async def _keepalive_loop():
                async with aiohttp.ClientSession() as session:
                    while True:
                        await asyncio.sleep(240)
                        for ping_url in (f"{web_dashboard_url}/healthz", f"{bot_self_url}/health"):
                            try:
                                async with session.get(ping_url, timeout=aiohttp.ClientTimeout(total=8)):
                                    pass
                            except Exception:
                                pass

            bot_holder["keepalive_task"] = asyncio.create_task(_keepalive_loop())
    except Exception as e:
        log.warning("Could not start cloud health server on port %s: %s", port_str, e)


# ── entrypoint ────────────────────────────────────────────────────────────────
async def main():
    bot_holder: dict = {"bot": None}
    await start_health_server(bot_holder)

    # Try full privileged intents -> message_content only -> default intents
    attempt_intents: list[tuple[str, discord.Intents]] = []
    if os.getenv("ENABLE_PRIVILEGED_INTENTS", "false").lower() == "true":
        attempt_intents.append(("members+message_content", intents))
        msg_only = discord.Intents.default()
        msg_only.voice_states = True
        msg_only.message_content = True
        attempt_intents.append(("message_content_only", msg_only))
    default_only = discord.Intents.default()
    default_only.voice_states = True
    attempt_intents.append(("default", default_only))

    idx = 0
    backoff = 5
    while idx < len(attempt_intents):
        mode, intent_cfg = attempt_intents[idx]
        bot = None
        try:
            bot = Codex(intents_override=intent_cfg)
            bot.add_command(help_cmd)
            bot_holder["bot"] = bot
            async with bot:
                log.info("Starting bot with intent mode: %s", mode)
                await bot.start(TOKEN)
        except discord.errors.PrivilegedIntentsRequired:
            log.warning(
                "Intent mode '%s' rejected by Discord Developer Portal; trying next fallback.",
                mode,
            )
            idx += 1
        except discord.HTTPException as exc:
            if bot and bot._ready_at > 0:
                backoff = 5
            if exc.status == 429:
                retry_hdr = exc.response.headers.get("Retry-After") if exc.response else None
                try:
                    retry_s = float(retry_hdr) if retry_hdr else 0.0
                except ValueError:
                    retry_s = 0.0
                wait_s = max(90.0, retry_s, float(backoff))
                log.warning("Discord 429 rate-limit during login/gateway (%s); cooling down for %.0fs...", exc, wait_s)
                await asyncio.sleep(wait_s)
                backoff = min(600, max(120, int(backoff) * 2))
            else:
                log.warning("Discord HTTP error (%s); reconnecting in %ds...", exc, backoff)
                await asyncio.sleep(backoff)
                backoff = min(120, backoff * 2)
        except (OSError, discord.GatewayNotFound) as exc:
            if bot and bot._ready_at > 0:
                backoff = 5
            log.warning("Gateway connection interrupted (%s); reconnecting in %ds...", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(120, backoff * 2)
        except Exception as exc:
            if bot and bot._ready_at > 0:
                backoff = 5
            log.exception("Unexpected bot runner error (%s); restarting in %ds...", exc, backoff)
            await asyncio.sleep(backoff)
            backoff = min(120, backoff * 2)


if __name__ == "__main__":
    asyncio.run(main())


