"""
cogs/economy.py
---------------
Economy & casino cog inspired by Heist:
wallet/bank management, daily/beg/work, transfers, rob, leaderboard,
and casino games (slots, dice, coinflip, blackjack).
"""
import random
from datetime import datetime, timezone, timedelta
from typing import Optional

import discord
from discord.ext import commands
from pymongo import ReturnDocument

from utils.db import economy_col


class Economy(commands.Cog):
    """Economy, banking, and casino games."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot

    @staticmethod
    def _embed(color: discord.Color, title: str, description: str = "") -> discord.Embed:
        return discord.Embed(
            title=title,
            description=description,
            color=color,
            timestamp=datetime.now(timezone.utc),
        )

    @staticmethod
    async def _defer_if_slash(ctx: commands.Context):
        """Acknowledge slash invocations immediately so DB roundtrips never hit Discord's 3s window."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()

    @staticmethod
    def _parse_amount(raw: str, available: int) -> Optional[int]:
        """Parse either 'all' or a positive integer amount safely."""
        if raw.strip().lower() == "all":
            return available
        try:
            return int(raw)
        except ValueError:
            return None

    async def _get_account(self, user_id: int) -> dict:
        doc = await economy_col.find_one({"user_id": user_id})
        if not doc:
            doc = {
                "user_id": user_id,
                "wallet": 500,
                "bank": 0,
                "bank_limit": 5000,
                "last_daily": None,
                "last_beg": None,
                "last_work": None,
            }
            await economy_col.insert_one(doc)
        return doc

    async def _add_wallet(self, user_id: int, amount: int) -> dict:
        await self._get_account(user_id)
        return await economy_col.find_one_and_update(
            {"user_id": user_id},
            {"$inc": {"wallet": amount}},
            return_document=ReturnDocument.AFTER,
        )

    # ── core economy ──────────────────────────────────────────────────────

    @commands.hybrid_command(name="balance", aliases=["bal"])
    async def balance(self, ctx: commands.Context, member: Optional[discord.Member] = None):
        """Check your or another member's wallet and bank balance."""
        await self._defer_if_slash(ctx)
        target = member or ctx.author
        acc = await self._get_account(target.id)
        embed = self._embed(discord.Color.blurple(), f"💳 {target.display_name}'s Balance")
        embed.add_field(name="Wallet", value=f"**${acc['wallet']:,}**", inline=True)
        embed.add_field(
            name="Bank",
            value=f"**${acc['bank']:,}** / ${acc.get('bank_limit', 5000):,}",
            inline=True,
        )
        embed.add_field(
            name="Net Worth",
            value=f"**${acc['wallet'] + acc['bank']:,}**",
            inline=True,
        )
        embed.set_thumbnail(url=target.display_avatar.url)
        await ctx.send(embed=embed)

    @commands.hybrid_command(name="daily")
    async def daily(self, ctx: commands.Context):
        """Claim your daily cash reward ($1,000)."""
        await self._defer_if_slash(ctx)
        acc = await self._get_account(ctx.author.id)
        now = datetime.now(timezone.utc)
        last = acc.get("last_daily")
        if last and last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)
        if last and (now - last) < timedelta(hours=24):
            rem = timedelta(hours=24) - (now - last)
            hrs, rem_s = divmod(int(rem.total_seconds()), 3600)
            mins = rem_s // 60
            return await ctx.send(
                embed=self._embed(
                    discord.Color.orange(),
                    "⏳ Daily Cooldown",
                    f"Come back in **{hrs}h {mins}m** to claim your next daily.",
                )
            )
        reward = random.randint(900, 1500)
        await economy_col.update_one(
            {"user_id": ctx.author.id},
            {"$inc": {"wallet": reward}, "$set": {"last_daily": now}},
        )
        await ctx.send(
            embed=self._embed(
                discord.Color.green(),
                "💰 Daily Claimed",
                f"You received **${reward:,}** in your wallet!",
            )
        )

    @commands.hybrid_command(name="beg")
    @commands.cooldown(1, 30, commands.BucketType.user)
    async def beg(self, ctx: commands.Context):
        """Beg for spare change."""
        await self._defer_if_slash(ctx)
        if random.random() < 0.2:
            return await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "😶 No Luck",
                    "Nobody dropped any coins this time. Try again in 30s.",
                )
            )
        amount = random.randint(25, 180)
        await self._add_wallet(ctx.author.id, amount)
        await ctx.send(
            embed=self._embed(
                discord.Color.green(),
                "🪙 Spare Change",
                f"A kind stranger tossed you **${amount:,}**!",
            )
        )

    @commands.hybrid_command(name="work")
    @commands.cooldown(1, 300, commands.BucketType.user)
    async def work(self, ctx: commands.Context):
        """Work a shift to earn cash."""
        await self._defer_if_slash(ctx)
        jobs = [
            "patched a Discord webhook",
            "moderated a chaotic VC",
            "shipped a production hotfix",
            "guarded the server vault",
        ]
        pay = random.randint(250, 650)
        await self._add_wallet(ctx.author.id, pay)
        await ctx.send(
            embed=self._embed(
                discord.Color.green(),
                "💼 Shift Complete",
                f"You {random.choice(jobs)} and earned **${pay:,}**!",
            )
        )

    @commands.hybrid_command(name="deposit", aliases=["dep"])
    async def deposit(self, ctx: commands.Context, amount: str):
        """Deposit cash from your wallet into your bank (number or 'all')."""
        await self._defer_if_slash(ctx)
        acc = await self._get_account(ctx.author.id)
        space = max(0, acc.get("bank_limit", 5000) - acc["bank"])
        if space == 0:
            return await ctx.send(
                embed=self._embed(discord.Color.red(), "🏦 Bank Full", "Your bank vault is at capacity.")
            )
        val = self._parse_amount(amount, acc["wallet"])
        if val is None or val <= 0 or val > acc["wallet"]:
            return await ctx.send(
                embed=self._embed(discord.Color.red(), "❌ Invalid Amount", "Insufficient wallet funds.")
            )
        to_dep = min(val, space)
        await economy_col.update_one(
            {"user_id": ctx.author.id},
            {"$inc": {"wallet": -to_dep, "bank": to_dep}},
        )
        await ctx.send(
            embed=self._embed(discord.Color.green(), "🏦 Deposited", f"Moved **${to_dep:,}** to your bank.")
        )

    @commands.hybrid_command(name="withdraw", aliases=["wd"])
    async def withdraw(self, ctx: commands.Context, amount: str):
        """Withdraw cash from your bank into your wallet (number or 'all')."""
        await self._defer_if_slash(ctx)
        acc = await self._get_account(ctx.author.id)
        val = self._parse_amount(amount, acc["bank"])
        if val is None or val <= 0 or val > acc["bank"]:
            return await ctx.send(
                embed=self._embed(discord.Color.red(), "❌ Invalid Amount", "Insufficient bank balance.")
            )
        await economy_col.update_one(
            {"user_id": ctx.author.id},
            {"$inc": {"wallet": val, "bank": -val}},
        )
        await ctx.send(
            embed=self._embed(discord.Color.green(), "💵 Withdrawn", f"Moved **${val:,}** to your wallet.")
        )

    @commands.hybrid_command(name="pay", aliases=["give"])
    async def pay(self, ctx: commands.Context, member: discord.Member, amount: int):
        """Send cash from your wallet to another user."""
        await self._defer_if_slash(ctx)
        if member.bot or member.id == ctx.author.id:
            return await ctx.send("Choose another member to pay.")
        if amount <= 0:
            return await ctx.send("Amount must be positive.")
        acc = await self._get_account(ctx.author.id)
        if acc["wallet"] < amount:
            return await ctx.send(
                embed=self._embed(discord.Color.red(), "❌ Insufficient Funds", "Not enough cash in wallet.")
            )
        await self._add_wallet(ctx.author.id, -amount)
        await self._add_wallet(member.id, amount)
        await ctx.send(
            embed=self._embed(
                discord.Color.green(),
                "💸 Transfer Complete",
                f"{ctx.author.mention} sent **${amount:,}** to {member.mention}.",
            )
        )

    @commands.hybrid_command(name="rob")
    @commands.cooldown(1, 120, commands.BucketType.user)
    async def rob(self, ctx: commands.Context, member: discord.Member):
        """Attempt to rob cash from another member's wallet."""
        await self._defer_if_slash(ctx)
        if member.bot or member.id == ctx.author.id:
            return await ctx.send("You can't rob that target.")
        target_acc = await self._get_account(member.id)
        if target_acc["wallet"] < 100:
            return await ctx.send(
                embed=self._embed(discord.Color.orange(), "🪙 Not Worth It", "Target has less than $100 in wallet.")
            )
        if random.random() < 0.45:
            steal = random.randint(50, max(50, target_acc["wallet"] // 3))
            await self._add_wallet(member.id, -steal)
            await self._add_wallet(ctx.author.id, steal)
            await ctx.send(
                embed=self._embed(
                    discord.Color.green(),
                    "🥷 Heist Succeeded",
                    f"You stole **${steal:,}** from {member.mention}!",
                )
            )
        else:
            fine = min(200, (await self._get_account(ctx.author.id))["wallet"])
            await self._add_wallet(ctx.author.id, -fine)
            await ctx.send(
                embed=self._embed(
                    discord.Color.red(),
                    "🚨 Busted",
                    f"You got caught and paid a **${fine:,}** fine!",
                )
            )

    @commands.hybrid_command(name="leaderboard", aliases=["lb"])
    async def leaderboard(self, ctx: commands.Context):
        """View the top 10 richest users."""
        await self._defer_if_slash(ctx)
        docs = await economy_col.find({}).to_list(length=100)
        docs.sort(key=lambda d: d.get("wallet", 0) + d.get("bank", 0), reverse=True)
        lines = []
        for idx, d in enumerate(docs[:10], start=1):
            total = d.get("wallet", 0) + d.get("bank", 0)
            lines.append(f"`#{idx}` <@{d['user_id']}> — **${total:,}**")
        await ctx.send(
            embed=self._embed(
                discord.Color.gold(),
                "🏆 Economy Leaderboard",
                "\n".join(lines) if lines else "No accounts yet.",
            )
        )

    # ── casino games ──────────────────────────────────────────────────────

    @commands.hybrid_command(name="slots")
    async def slots(self, ctx: commands.Context, bet: int):
        """Spin the slot machine."""
        await self._defer_if_slash(ctx)
        if bet <= 0:
            return await ctx.send("Bet must be positive.")
        acc = await self._get_account(ctx.author.id)
        if acc["wallet"] < bet:
            return await ctx.send("Insufficient wallet balance.")

        icons = ["🍒", "🍋", "🍇", "💎", "7️⃣"]
        reels = [random.choice(icons) for _ in range(3)]
        if reels[0] == reels[1] == reels[2]:
            mult = 5 if reels[0] == "7️⃣" else 3
            win = bet * mult
            await self._add_wallet(ctx.author.id, win)
            msg = f"**{' | '.join(reels)}**\nJackpot! You won **${win:,}**!"
            color = discord.Color.green()
        elif reels[0] == reels[1] or reels[1] == reels[2] or reels[0] == reels[2]:
            win = int(bet * 0.5)
            await self._add_wallet(ctx.author.id, win)
            msg = f"**{' | '.join(reels)}**\nPair! You won **${win:,}**."
            color = discord.Color.gold()
        else:
            await self._add_wallet(ctx.author.id, -bet)
            msg = f"**{' | '.join(reels)}**\nYou lost **${bet:,}**."
            color = discord.Color.red()

        await ctx.send(embed=self._embed(color, "🎰 Slots", msg))

    @commands.hybrid_command(name="dice")
    async def dice(self, ctx: commands.Context, bet: int):
        """Roll dice against the house."""
        await self._defer_if_slash(ctx)
        if bet <= 0:
            return await ctx.send("Bet must be positive.")
        acc = await self._get_account(ctx.author.id)
        if acc["wallet"] < bet:
            return await ctx.send("Insufficient wallet balance.")

        you, house = random.randint(1, 6), random.randint(1, 6)
        if you > house:
            await self._add_wallet(ctx.author.id, bet)
            desc = f"You rolled **{you}** vs House **{house}** — You won **${bet:,}**!"
            color = discord.Color.green()
        elif you < house:
            await self._add_wallet(ctx.author.id, -bet)
            desc = f"You rolled **{you}** vs House **{house}** — You lost **${bet:,}**."
            color = discord.Color.red()
        else:
            desc = f"Both rolled **{you}** — Push! Bet returned."
            color = discord.Color.blurple()
        await ctx.send(embed=self._embed(color, "🎲 Dice", desc))

    @commands.hybrid_command(name="ecocoinflip", aliases=["cf"])
    async def eco_coinflip(self, ctx: commands.Context, side: str, bet: int):
        """Bet on a coinflip (heads/tails)."""
        await self._defer_if_slash(ctx)
        choice = side.lower()
        if choice not in ("heads", "tails", "h", "t"):
            return await ctx.send("Choose `heads` or `tails`.")
        norm = "heads" if choice.startswith("h") else "tails"
        if bet <= 0:
            return await ctx.send("Bet must be positive.")
        acc = await self._get_account(ctx.author.id)
        if acc["wallet"] < bet:
            return await ctx.send("Insufficient wallet balance.")

        result = random.choice(["heads", "tails"])
        if result == norm:
            await self._add_wallet(ctx.author.id, bet)
            await ctx.send(
                embed=self._embed(discord.Color.green(), "🪙 Coinflip", f"Landed on **{result}**! Won **${bet:,}**.")
            )
        else:
            await self._add_wallet(ctx.author.id, -bet)
            await ctx.send(
                embed=self._embed(discord.Color.red(), "🪙 Coinflip", f"Landed on **{result}**. Lost **${bet:,}**.")
            )

    @commands.hybrid_command(name="blackjack", aliases=["bj"])
    async def blackjack(self, ctx: commands.Context, bet: int):
        """Quick-hand Blackjack against the dealer."""
        await self._defer_if_slash(ctx)
        if bet <= 0:
            return await ctx.send("Bet must be positive.")
        acc = await self._get_account(ctx.author.id)
        if acc["wallet"] < bet:
            return await ctx.send("Insufficient wallet balance.")

        deck = [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10, 11] * 4
        random.shuffle(deck)

        def score(hand: list[int]) -> int:
            total = sum(hand)
            aces = hand.count(11)
            while total > 21 and aces:
                total -= 10
                aces -= 1
            return total

        player = [deck.pop(), deck.pop()]
        dealer = [deck.pop(), deck.pop()]
        while score(player) < 17:
            player.append(deck.pop())
        while score(dealer) < 17:
            dealer.append(deck.pop())

        ps, ds = score(player), score(dealer)
        if ps > 21 or (ds <= 21 and ds > ps):
            await self._add_wallet(ctx.author.id, -bet)
            outcome, color = f"Dealer wins! Lost **${bet:,}**.", discord.Color.red()
        elif ds > 21 or ps > ds:
            await self._add_wallet(ctx.author.id, bet)
            outcome, color = f"You win **${bet:,}**!", discord.Color.green()
        else:
            outcome, color = "Push — bet returned.", discord.Color.blurple()

        await ctx.send(
            embed=self._embed(
                color,
                "🃏 Blackjack",
                f"**Your hand:** {player} (`{ps}`)\n**Dealer hand:** {dealer} (`{ds}`)\n\n{outcome}",
            )
        )


async def setup(bot: commands.Bot):
    await bot.add_cog(Economy(bot))
