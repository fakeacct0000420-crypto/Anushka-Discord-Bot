"""
cogs/fun.py
-----------
Fun, mini-games, and safe math/text commands inspired by Heist.
"""
import ast
import operator
import random
from typing import Optional

import discord
from discord.ext import commands

_SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}


def _safe_eval(node: ast.AST) -> float:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_OPS:
        return _SAFE_OPS[type(node.op)](_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_OPS:
        return _SAFE_OPS[type(node.op)](_safe_eval(node.operand))
    raise ValueError("Unsupported expression")


class RPSView(discord.ui.View):
    def __init__(self, author_id: int):
        super().__init__(timeout=30)
        self.author_id = author_id

    async def _play(self, interaction: discord.Interaction, choice: str):
        if interaction.user.id != self.author_id:
            return await interaction.response.send_message("Start your own `!rps` game!", ephemeral=True)
        bot_choice = random.choice(["rock", "paper", "scissors"])
        wins = {"rock": "scissors", "paper": "rock", "scissors": "paper"}
        if choice == bot_choice:
            res = f"Tie! Both chose **{choice}**."
        elif wins[choice] == bot_choice:
            res = f"You win! **{choice}** beats **{bot_choice}**."
        else:
            res = f"You lose! **{bot_choice}** beats **{choice}**."
        for item in self.children:
            item.disabled = True
        await interaction.response.edit_message(content=res, view=self)

    @discord.ui.button(label="Rock", emoji="🪨", style=discord.ButtonStyle.secondary)
    async def rock(self, interaction: discord.Interaction, _: discord.ui.Button):
        await self._play(interaction, "rock")

    @discord.ui.button(label="Paper", emoji="📄", style=discord.ButtonStyle.secondary)
    async def paper(self, interaction: discord.Interaction, _: discord.ui.Button):
        await self._play(interaction, "paper")

    @discord.ui.button(label="Scissors", emoji="✂️", style=discord.ButtonStyle.secondary)
    async def scissors(self, interaction: discord.Interaction, _: discord.ui.Button):
        await self._play(interaction, "scissors")


class Fun(commands.Cog):
    """Fun, ratings, and mini-game commands."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    @commands.hybrid_command(name="8ball")
    async def eightball(self, ctx: commands.Context, *, question: str):
        """Ask the magic 8-ball a yes/no question."""
        answers = [
            "It is certain.", "Without a doubt.", "Yes — definitely.",
            "Ask again later.", "Cannot predict now.",
            "Don't count on it.", "My sources say no.", "Very doubtful.",
        ]
        embed = discord.Embed(
            title="🎱 Magic 8-Ball",
            description=f"**Question:** {question}\n**Answer:** {random.choice(answers)}",
            color=discord.Color.blurple(),
        )
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="coinflip")
    async def coinflip(self, ctx: commands.Context):
        """Flip a fair coin."""
        await ctx.send(f"🪙 Landed on **{random.choice(['Heads', 'Tails'])}**!")

    @commands.hybrid_command(name="rps")
    async def rps(self, ctx: commands.Context):
        """Play Rock Paper Scissors with interactive buttons."""
        await ctx.send("Choose your move:", view=RPSView(ctx.author.id))

    @commands.hybrid_command(name="rate")
    async def rate(self, ctx: commands.Context, *, thing: str):
        """Rate anything out of 100."""
        score = random.randint(0, 100)
        await ctx.send(f"📊 I rate **{thing}** a **{score}/100**.")

    @commands.hybrid_command(name="aura")
    async def aura(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """Check someone's aura level."""
        target = member or ctx.author
        rng = random.Random(target.id)
        pts = rng.randint(-5000, 15000)
        await ctx.send(f"✨ {target.mention} has **{pts:,} aura**.")

    @commands.hybrid_command(name="rizz")
    async def rizz(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """Measure someone's rizz percentage."""
        target = member or ctx.author
        pct = random.randint(0, 100)
        await ctx.send(f"💘 {target.mention} has **{pct}% rizz**.")

    @commands.hybrid_command(name="roast")
    async def roast(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """Drop a lighthearted roast."""
        target = member or ctx.author
        roasts = [
            "looks like they use Internet Explorer to download Chrome.",
            "brings a spoon to a knife fight and still misses.",
            "has the energy of a Monday morning alarm.",
            "types `!help` in general chat and still gets lost.",
        ]
        await ctx.send(f"🔥 {target.mention} {random.choice(roasts)}")

    @commands.hybrid_command(name="math")
    async def math_cmd(self, ctx: commands.Context, *, expression: str):
        """Safely evaluate a math expression."""
        try:
            tree = ast.parse(expression.strip(), mode="eval")
            result = _safe_eval(tree.body)
            await ctx.send(f"🧮 `{expression}` = **{result}**")
        except Exception:
            await ctx.send("❌ Invalid math expression. Supports `+`, `-`, `*`, `/`, `//`, `%`, `**`.")

    @commands.hybrid_command(name="asciify")
    async def asciify(self, ctx: commands.Context, *, text: str):
        """Render short text in a clean monospace banner."""
        clean = text.strip()[:40]
        border = "+" + "-" * (len(clean) + 2) + "+"
        await ctx.send(f"```\n{border}\n| {clean} |\n{border}\n```")


async def setup(bot: commands.Bot):
    await bot.add_cog(Fun(bot))
