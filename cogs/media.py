"""
cogs/media.py
-------------
Media & text meme generators inspired by Heist (/generate, /media).
"""
import discord
from discord.ext import commands


class Media(commands.Cog):
    """Media & fun generator commands."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    @commands.hybrid_group(name="generate", invoke_without_command=True)
    async def generate(self, ctx: commands.Context):
        """Generate fun Discord-themed cards (!generate rip|achievement|quote)."""
        await ctx.send("Usage: `!generate rip @user`, `!generate achievement <text>`, `!generate quote @user <text>`")

    @generate.command(name="rip")
    async def gen_rip(self, ctx: commands.Context, member: discord.Member):
        """Generate a playful RIP tombstone embed."""
        embed = discord.Embed(
            title="🪦 R.I.P.",
            description=f"Here lies {member.mention}\n*Gone, but never forgotten.*",
            color=discord.Color.dark_grey(),
        )
        embed.set_thumbnail(url=member.display_avatar.url)
        await ctx.send(embed=embed)

    @generate.command(name="achievement")
    async def gen_achievement(self, ctx: commands.Context, *, title: str):
        """Generate a Minecraft-style achievement embed."""
        embed = discord.Embed(
            title="🏆 Achievement Get!",
            description=f"**{title[:80]}**",
            color=discord.Color.gold(),
        )
        await ctx.send(embed=embed)

    @generate.command(name="quote")
    async def gen_quote(self, ctx: commands.Context, member: discord.Member, *, text: str):
        """Format a quote card for a member."""
        embed = discord.Embed(
            description=f"“{text}”\n\n— {member.mention}",
            color=discord.Color.red(),
        )
        embed.set_thumbnail(url=member.display_avatar.url)
        await ctx.send(embed=embed)


async def setup(bot: commands.Bot):
    await bot.add_cog(Media(bot))
