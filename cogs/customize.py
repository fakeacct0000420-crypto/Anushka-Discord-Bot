"""
cogs/customize.py
-----------------
Server & bot profile customization cog inspired by Heist (/customize, /settings).
"""
import discord
from discord.ext import commands

from utils.db import servers_col
from utils.checks import is_moderator


class Customize(commands.Cog):
    """Server customization and settings."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    @commands.hybrid_command(name="settings")
    @is_moderator()
    async def settings(self, ctx: commands.Context):
        """View current server configuration stored in MongoDB."""
        doc = await servers_col.find_one({"guild_id": ctx.guild.id}) or {}
        embed = discord.Embed(title=f"⚙️ Settings — {ctx.guild.name}", color=discord.Color.red())
        embed.add_field(name="Mod Role", value=f"<@&{doc['moderator_role']}>" if doc.get("moderator_role") else "Not set", inline=True)
        embed.add_field(name="Music Role", value=f"<@&{doc['music_role']}>" if doc.get("music_role") else "Not set", inline=True)
        embed.add_field(name="Theme Accent", value=doc.get("accent_color", "#8B0D1A"), inline=True)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="customize")
    @is_moderator()
    async def customize_color(self, ctx: commands.Context, hex_color: str):
        """Set the server's embed accent color (e.g. !customize #8B0D1A)."""
        clean = hex_color.strip().lstrip("#")
        if len(clean) != 6:
            return await ctx.send("Provide a valid 6-digit hex color like `#8B0D1A`.")
        try:
            int(clean, 16)
        except ValueError:
            return await ctx.send("Invalid hex color.")
        await servers_col.update_one(
            {"guild_id": ctx.guild.id},
            {"$set": {"accent_color": f"#{clean.upper()}"}},
            upsert=True,
        )
        await ctx.send(f"🎨 Saved server accent color as `#{clean.upper()}`.")


async def setup(bot: commands.Bot):
    await bot.add_cog(Customize(bot))
