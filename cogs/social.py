"""
cogs/social.py
--------------
Action / roleplay commands and persistent Family (marry, adopt, divorce)
system inspired by Heist.
"""
from typing import Optional

import discord
from discord.ext import commands

from utils.db import family_col


class Social(commands.Cog):
    """Action, roleplay, and family commands."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    async def _action(self, ctx: commands.Context, member: discord.Member, verb: str, emoji: str):
        embed = discord.Embed(
            description=f"{emoji} {ctx.author.mention} **{verb}** {member.mention}!",
            color=discord.Color.magenta(),
        )
        await ctx.send(embed=embed)

    # ── actions ───────────────────────────────────────────────────────────

    @commands.hybrid_command(name="hug")
    async def hug(self, ctx: commands.Context, member: discord.Member):
        """Hug another member."""
        await self._action(ctx, member, "warmly hugged", "🫂")

    @commands.hybrid_command(name="kiss")
    async def kiss(self, ctx: commands.Context, member: discord.Member):
        """Kiss another member."""
        await self._action(ctx, member, "kissed", "💋")

    @commands.hybrid_command(name="cuddle")
    async def cuddle(self, ctx: commands.Context, member: discord.Member):
        """Cuddle another member."""
        await self._action(ctx, member, "cuddled", "🥰")

    @commands.hybrid_command(name="pat")
    async def pat(self, ctx: commands.Context, member: discord.Member):
        """Pat another member."""
        await self._action(ctx, member, "patted", "🫶")

    @commands.hybrid_command(name="bite")
    async def bite(self, ctx: commands.Context, member: discord.Member):
        """Playfully bite another member."""
        await self._action(ctx, member, "bit", "😈")

    @commands.hybrid_command(name="highfive")
    async def highfive(self, ctx: commands.Context, member: discord.Member):
        """High-five another member."""
        await self._action(ctx, member, "high-fived", "🙌")

    @commands.hybrid_command(name="handhold")
    async def handhold(self, ctx: commands.Context, member: discord.Member):
        """Hold hands with another member."""
        await self._action(ctx, member, "held hands with", "🤝")

    @commands.hybrid_command(name="baka")
    async def baka(self, ctx: commands.Context, member: discord.Member):
        """Call someone a baka."""
        await self._action(ctx, member, "called a baka at", "💢")

    # ── family ────────────────────────────────────────────────────────────

    @commands.hybrid_command(name="marry")
    async def marry(self, ctx: commands.Context, member: discord.Member):
        """Marry another member."""
        if member.bot or member.id == ctx.author.id:
            return await ctx.send("Choose another member to marry.")
        existing = await family_col.find_one({"user_id": ctx.author.id})
        if existing and existing.get("partner_id"):
            return await ctx.send("You're already married! Use `!divorce` first.")
        target_doc = await family_col.find_one({"user_id": member.id})
        if target_doc and target_doc.get("partner_id"):
            return await ctx.send(f"{member.mention} is already married.")

        await family_col.update_one(
            {"user_id": ctx.author.id},
            {"$set": {"partner_id": member.id}},
            upsert=True,
        )
        await family_col.update_one(
            {"user_id": member.id},
            {"$set": {"partner_id": ctx.author.id}},
            upsert=True,
        )
        await ctx.send(f"💍 {ctx.author.mention} and {member.mention} are now married!")

    @commands.hybrid_command(name="divorce")
    async def divorce(self, ctx: commands.Context):
        """Divorce your current partner."""
        doc = await family_col.find_one({"user_id": ctx.author.id})
        if not doc or not doc.get("partner_id"):
            return await ctx.send("You are not currently married.")
        partner_id = doc["partner_id"]
        await family_col.update_one({"user_id": ctx.author.id}, {"$set": {"partner_id": None}})
        await family_col.update_one({"user_id": partner_id}, {"$set": {"partner_id": None}})
        await ctx.send(f"💔 {ctx.author.mention} divorced <@{partner_id}>.")

    @commands.hybrid_command(name="adopt")
    async def adopt(self, ctx: commands.Context, member: discord.Member):
        """Adopt another member into your family."""
        if member.bot or member.id == ctx.author.id:
            return await ctx.send("Choose another member to adopt.")
        await family_col.update_one(
            {"user_id": ctx.author.id},
            {"$addToSet": {"children": member.id}},
            upsert=True,
        )
        await ctx.send(f"🏡 {ctx.author.mention} adopted {member.mention}!")

    @commands.hybrid_command(name="family")
    async def family(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """View your or another member's family tree."""
        target = member or ctx.author
        doc = await family_col.find_one({"user_id": target.id}) or {}
        partner = f"<@{doc['partner_id']}>" if doc.get("partner_id") else "Single"
        children = ", ".join(f"<@{c}>" for c in doc.get("children", [])) or "None"
        embed = discord.Embed(title=f"👪 {target.display_name}'s Family", color=discord.Color.blurple())
        embed.add_field(name="Partner", value=partner, inline=False)
        embed.add_field(name="Children", value=children, inline=False)
        await ctx.send(embed=embed)


async def setup(bot: commands.Bot):
    await bot.add_cog(Social(bot))
