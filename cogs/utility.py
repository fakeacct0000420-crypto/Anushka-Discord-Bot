"""
cogs/utility.py
---------------
Utility & Info commands inspired by Heist:
about, ping, avatar, banner, serveravatar, serverbanner, userinfo, serverinfo,
invite, base64 encode/decode, color inspect, tags, timezone.
"""
import base64
from datetime import datetime, timezone
from typing import Optional

import discord
from discord.ext import commands

from utils.db import tags_col, servers_col


class Utility(commands.Cog):
    """Information, encoding, color, and tag utilities."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    # ── info ──────────────────────────────────────────────────────────────

    @commands.hybrid_command(name="ping")
    async def ping(self, ctx: commands.Context):
        """Check Anushka's gateway latency."""
        ms = round(self.bot.latency * 1000)
        await ctx.send(f"🏓 Pong! **{ms}ms**")

    @commands.hybrid_command(name="about")
    async def about(self, ctx: commands.Context):
        """Show information about Anushka."""
        embed = discord.Embed(
            title="🤖 Anushka",
            description=(
                "Autonomous Discord moderation, 5-tier strike escalation, "
                "AntiNuke protection, Economy, Fun, Social, Giveaways, and Music."
            ),
            color=discord.Color.from_rgb(85, 120, 208),
        )
        embed.add_field(name="Servers", value=str(len(self.bot.guilds)), inline=True)
        embed.add_field(name="Commands", value=str(len(self.bot.commands)), inline=True)
        embed.add_field(name="Dashboard", value="[anushka-discord-bot-web.onrender.com](https://anushka-discord-bot-web.onrender.com)", inline=False)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="invite")
    async def invite(self, ctx: commands.Context):
        """Get Anushka's OAuth2 invite link."""
        url = f"https://discord.com/oauth2/authorize?client_id={self.bot.user.id}&permissions=8&scope=bot%20applications.commands"
        await ctx.send(f"➕ **Invite Anushka:** {url}")

    @commands.hybrid_command(name="avatar", aliases=["pfp"])
    async def avatar(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """View a user's avatar."""
        target = member or ctx.author
        embed = discord.Embed(title=f"🖼️ {target.display_name}'s Avatar", color=discord.Color.blurple())
        embed.set_image(url=target.display_avatar.url)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="banner")
    async def banner(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """View a user's profile banner."""
        target = member or ctx.author
        user = await self.bot.fetch_user(target.id)
        if not user.banner:
            return await ctx.send(f"{target.display_name} does not have a banner.")
        embed = discord.Embed(title=f"🎨 {target.display_name}'s Banner", color=discord.Color.blurple())
        embed.set_image(url=user.banner.url)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="serveravatar")
    async def serveravatar(self, ctx: commands.Context):
        """View the current server's icon."""
        if not ctx.guild.icon:
            return await ctx.send("This server has no icon.")
        embed = discord.Embed(title=f"🏰 {ctx.guild.name} Icon", color=discord.Color.blurple())
        embed.set_image(url=ctx.guild.icon.url)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="serverbanner")
    async def serverbanner(self, ctx: commands.Context):
        """View the current server's banner."""
        if not ctx.guild.banner:
            return await ctx.send("This server has no banner.")
        embed = discord.Embed(title=f"🏰 {ctx.guild.name} Banner", color=discord.Color.blurple())
        embed.set_image(url=ctx.guild.banner.url)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="userinfo", aliases=["me"])
    async def userinfo(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """Display detailed info about a member."""
        target = member or ctx.author
        embed = discord.Embed(title=f"👤 {target}", color=target.color or discord.Color.blurple())
        embed.set_thumbnail(url=target.display_avatar.url)
        embed.add_field(name="ID", value=f"`{target.id}`", inline=True)
        embed.add_field(name="Created", value=f"<t:{int(target.created_at.timestamp())}:R>", inline=True)
        if target.joined_at:
            embed.add_field(name="Joined", value=f"<t:{int(target.joined_at.timestamp())}:R>", inline=True)
        embed.add_field(name="Top Role", value=target.top_role.mention, inline=True)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="serverinfo")
    async def serverinfo(self, ctx: commands.Context):
        """Display info about the current server."""
        g = ctx.guild
        embed = discord.Embed(title=f"🏰 {g.name}", color=discord.Color.blurple())
        if g.icon:
            embed.set_thumbnail(url=g.icon.url)
        embed.add_field(name="Members", value=str(g.member_count), inline=True)
        embed.add_field(name="Channels", value=str(len(g.channels)), inline=True)
        embed.add_field(name="Roles", value=str(len(g.roles)), inline=True)
        embed.add_field(name="Owner", value=f"<@{g.owner_id}>", inline=True)
        await ctx.send(embed=embed)

    # ── utility ───────────────────────────────────────────────────────────

    @commands.hybrid_command(name="base64")
    async def base64_cmd(self, ctx: commands.Context, mode: str, *, text: str):
        """Encode or decode Base64 text (!base64 encode|decode <text>)."""
        m = mode.lower()
        try:
            if m in ("encode", "e"):
                out = base64.b64encode(text.encode("utf-8")).decode("utf-8")
                await ctx.send(f"```txt\n{out}\n```")
            elif m in ("decode", "d"):
                out = base64.b64decode(text.encode("utf-8")).decode("utf-8")
                await ctx.send(f"```txt\n{out}\n```")
            else:
                await ctx.send("Use `encode` or `decode`.")
        except Exception:
            await ctx.send("❌ Invalid Base64 input.")

    @commands.hybrid_command(name="color")
    async def color_cmd(self, ctx: commands.Context, hex_code: str):
        """Inspect a hex color (e.g. !color #5578d0)."""
        clean = hex_code.strip().lstrip("#")
        if len(clean) != 6:
            return await ctx.send("Provide a 6-digit hex color like `#5578d0`.")
        try:
            val = int(clean, 16)
        except ValueError:
            return await ctx.send("Invalid hex color.")
        r, g, b = (val >> 16) & 255, (val >> 8) & 255, val & 255
        embed = discord.Embed(
            title=f"🎨 #{clean.upper()}",
            description=f"**RGB:** `({r}, {g}, {b})`\n**Int:** `{val}`",
            color=discord.Color(val),
        )
        await ctx.send(embed=embed)

    @commands.hybrid_group(name="tags", invoke_without_command=True)
    async def tags(self, ctx: commands.Context, name: Optional[str] = None):
        """Fetch a custom server tag (!tags <name>)."""
        if not name:
            return await ctx.send("Use `!tags <name>`, `!tags create <name> <content>`, `!tags list`, or `!tags delete <name>`.")
        doc = await tags_col.find_one({"guild_id": ctx.guild.id, "name": name.lower()})
        if not doc:
            return await ctx.send(f"Tag `{name}` not found.")
        await ctx.send(doc["content"])

    @tags.command(name="create")
    async def tags_create(self, ctx: commands.Context, name: str, *, content: str):
        """Create or update a server tag."""
        await tags_col.update_one(
            {"guild_id": ctx.guild.id, "name": name.lower()},
            {"$set": {"content": content, "author_id": ctx.author.id, "updated_at": datetime.now(timezone.utc)}},
            upsert=True,
        )
        await ctx.send(f"✅ Saved tag `{name.lower()}`.")

    @tags.command(name="list")
    async def tags_list(self, ctx: commands.Context):
        """List all custom tags in this server."""
        docs = await tags_col.find({"guild_id": ctx.guild.id}).to_list(length=50)
        names = ", ".join(f"`{d['name']}`" for d in docs) or "No tags yet."
        await ctx.send(embed=discord.Embed(title="🏷️ Server Tags", description=names, color=discord.Color.blurple()))

    @tags.command(name="delete")
    async def tags_delete(self, ctx: commands.Context, name: str):
        """Delete a server tag."""
        res = await tags_col.delete_one({"guild_id": ctx.guild.id, "name": name.lower()})
        await ctx.send("✅ Tag deleted." if res.deleted_count else "Tag not found.")

    @commands.hybrid_command(name="timezone")
    async def timezone_cmd(self, ctx: commands.Context, offset: Optional[str] = None):
        """Set or view your UTC offset (e.g. !timezone +5:30)."""
        if offset:
            await servers_col.update_one(
                {"guild_id": ctx.guild.id, f"timezones.{ctx.author.id}": {"$exists": True}},
                {"$set": {f"timezones.{ctx.author.id}": offset}},
                upsert=False,
            )
            await servers_col.update_one(
                {"guild_id": ctx.guild.id},
                {"$set": {f"timezones.{ctx.author.id}": offset}},
                upsert=True,
            )
            return await ctx.send(f"🕒 Saved your timezone as `UTC{offset}`.")
        doc = await servers_col.find_one({"guild_id": ctx.guild.id})
        tz = (doc or {}).get("timezones", {}).get(str(ctx.author.id), "Not set")
        await ctx.send(f"🕒 Your timezone: `{tz}`")


async def setup(bot: commands.Bot):
    await bot.add_cog(Utility(bot))
