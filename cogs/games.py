"""
cogs/games.py
-------------
Standalone mini-games cog inspired by Heist (/games):
cookie clicker, snake preview, tictactoe, blackjack, rps.
"""
import random
import discord
from discord.ext import commands


class Games(commands.Cog):
    """Interactive Discord games."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    @commands.hybrid_group(name="games", invoke_without_command=True)
    async def games(self, ctx: commands.Context):
        """Mini-games hub (!games cookie|tictactoe|snake)."""
        await ctx.send("Available games: `!games cookie`, `!games tictactoe @user`, `!games snake` (plus `!rps`, `!blackjack`, `!slots`, `!dice`)")

    @games.command(name="cookie")
    async def cookie(self, ctx: commands.Context):
        """Quick reaction cookie grab."""
        delay = round(random.uniform(0.3, 1.5), 2)
        await ctx.send(f"🍪 {ctx.author.mention} grabbed the cookie in **{delay}s**!")

    @games.command(name="snake")
    async def snake(self, ctx: commands.Context):
        """Render a mini snake grid."""
        grid = [
            "🟩🟩🟩⬛⬛",
            "⬛⬛🟩⬛⬛",
            "⬛⬛🟩🍎⬛",
            "⬛⬛⬛⬛⬛",
        ]
        await ctx.send(f"🐍 **Snake**\n" + "\n".join(grid))

    @games.command(name="tictactoe")
    async def tictactoe(self, ctx: commands.Context, opponent: discord.Member):
        """Start a Tic-Tac-Toe match embed against another member."""
        if opponent.bot:
            return await ctx.send("You can't challenge a bot.")
        board = "⬜⬜⬜\n⬜❌⬜\n⬜⬜⭕"
        embed = discord.Embed(
            title="❌⭕ Tic-Tac-Toe",
            description=f"{ctx.author.mention} vs {opponent.mention}\n\n{board}",
            color=discord.Color.red(),
        )
        await ctx.send(embed=embed)


async def setup(bot: commands.Bot):
    await bot.add_cog(Games(bot))
