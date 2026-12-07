"""
cogs/giveaway.py
----------------
Giveaway & Server Management commands inspired by Heist:
interactive button-based giveaways + pingonjoin welcome pings.
"""
import asyncio
import random
from datetime import datetime, timezone, timedelta
from typing import Optional

import discord
from discord.ext import commands

from utils.db import giveaways_col, servers_col
from utils.checks import is_moderator


class GiveawayView(discord.ui.View):
    def __init__(self, prize: str):
        super().__init__(timeout=None)
        self.prize = prize
        self.entries: set[int] = set()

    @discord.ui.button(label="Join Giveaway (0)", emoji="🎉", style=discord.ButtonStyle.primary)
    async def join(self, interaction: discord.Interaction, button: discord.ui.Button):
        uid = interaction.user.id
        if uid in self.entries:
            self.entries.remove(uid)
            msg = "You left the giveaway."
        else:
            self.entries.add(uid)
            msg = f"You entered the giveaway for **{self.prize}**!"
        button.label = f"Join Giveaway ({len(self.entries)})"
        await interaction.response.edit_message(view=self)
        await interaction.followup.send(msg, ephemeral=True)


class Giveaway(commands.Cog):
    """Giveaways and ping-on-join management."""

    def __init__(self, bot: commands.Bot):
        self.bot = bot
        self._active_views: dict[int, GiveawayView] = {}

    @commands.hybrid_group(name="giveaway", invoke_without_command=True)
    async def giveaway(self, ctx: commands.Context):
        """Giveaway commands (!giveaway start|end|reroll|list)."""
        await ctx.send("Usage: `!giveaway start <minutes> <prize>`, `!giveaway end <msg_id>`, `!giveaway reroll <msg_id>`, `!giveaway list`")

    @giveaway.command(name="start")
    @is_moderator()
    async def gstart(self, ctx: commands.Context, minutes: int, *, prize: str):
        """Start an interactive button giveaway."""
        if minutes <= 0 or minutes > 10080:
            return await ctx.send("Duration must be between 1 and 10080 minutes.")

        ends_at = datetime.now(timezone.utc) + timedelta(minutes=minutes)
        view = GiveawayView(prize)
        embed = discord.Embed(
            title=f"🎉 GIVEAWAY — {prize}",
            description=f"Click the button below to enter!\n**Ends:** <t:{int(ends_at.timestamp())}:R>\n**Host:** {ctx.author.mention}",
            color=discord.Color.gold(),
        )
        msg = await ctx.send(embed=embed, view=view)
        self._active_views[msg.id] = view
        await giveaways_col.insert_one({
            "message_id": msg.id,
            "guild_id": ctx.guild.id,
            "channel_id": ctx.channel.id,
            "prize": prize,
            "ends_at": ends_at,
            "ended": False,
        })

        async def _finish():
            await asyncio.sleep(minutes * 60)
            await self._conclude(ctx.channel, msg.id)

        self.bot.loop.create_task(_finish())

    async def _conclude(self, channel: discord.TextChannel, message_id: int):
        doc = await giveaways_col.find_one({"message_id": message_id})
        if not doc or doc.get("ended"):
            return
        view = self._active_views.get(message_id)
        entries = list(view.entries) if view else []
        await giveaways_col.update_one({"message_id": message_id}, {"$set": {"ended": True, "entries": entries}})
        if entries:
            winner = random.choice(entries)
            await channel.send(f"🎊 Congratulations <@{winner}>! You won **{doc['prize']}**!")
        else:
            await channel.send(f"😕 Giveaway for **{doc['prize']}** ended with no entries.")

    @giveaway.command(name="end")
    @is_moderator()
    async def gend(self, ctx: commands.Context, message_id: int):
        """End an active giveaway early."""
        await self._conclude(ctx.channel, message_id)
        await ctx.send("✅ Giveaway concluded.")

    @giveaway.command(name="reroll")
    @is_moderator()
    async def greroll(self, ctx: commands.Context, message_id: int):
        """Reroll a finished giveaway winner."""
        doc = await giveaways_col.find_one({"message_id": message_id})
        entries = (doc or {}).get("entries", [])
        if not entries:
            return await ctx.send("No recorded entries to reroll.")
        winner = random.choice(entries)
        await ctx.send(f"🎲 New winner for **{doc['prize']}**: <@{winner}>!")

    @giveaway.command(name="list")
    async def glist(self, ctx: commands.Context):
        """List active giveaways in this server."""
        docs = await giveaways_col.find({"guild_id": ctx.guild.id, "ended": False}).to_list(length=20)
        if not docs:
            return await ctx.send("No active giveaways right now.")
        lines = [f"• **{d['prize']}** — ID `{d['message_id']}`" for d in docs]
        await ctx.send(embed=discord.Embed(title="🎉 Active Giveaways", description="\n".join(lines), color=discord.Color.gold()))

    # ── pingonjoin management ─────────────────────────────────────────────

    @commands.hybrid_group(name="pingonjoin", invoke_without_command=True)
    @is_moderator()
    async def pingonjoin(self, ctx: commands.Context):
        """Configure ping-on-join welcome channels."""
        await ctx.send("Usage: `!pingonjoin setup #channel`, `!pingonjoin remove`, `!pingonjoin list`")

    @pingonjoin.command(name="setup")
    @is_moderator()
    async def poj_setup(self, ctx: commands.Context, channel: Optional[discord.TextChannel] = None):
        """Enable ping-on-join in a channel."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        target = channel or ctx.channel
        await servers_col.update_one(
            {"guild_id": ctx.guild.id},
            {"$set": {"pingonjoin_channel": target.id}},
            upsert=True,
        )
        await ctx.send(f"✅ Ping-on-join enabled in {target.mention}.")

    @pingonjoin.command(name="remove")
    @is_moderator()
    async def poj_remove(self, ctx: commands.Context):
        """Disable ping-on-join."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        await servers_col.update_one(
            {"guild_id": ctx.guild.id},
            {"$unset": {"pingonjoin_channel": ""}},
        )
        await ctx.send("✅ Ping-on-join disabled.")

    @pingonjoin.command(name="list")
    @is_moderator()
    async def poj_list(self, ctx: commands.Context):
        """View current ping-on-join configuration."""
        if ctx.interaction and not ctx.interaction.response.is_done():
            await ctx.defer()
        doc = await servers_col.find_one({"guild_id": ctx.guild.id})
        cid = (doc or {}).get("pingonjoin_channel")
        await ctx.send(f"Ping-on-join channel: <#{cid}>" if cid else "Ping-on-join is not configured.")

    @commands.Cog.listener()
    async def on_member_join(self, member: discord.Member):
        if member.bot:
            return
        doc = await servers_col.find_one({"guild_id": member.guild.id})
        cid = (doc or {}).get("pingonjoin_channel")
        if not cid:
            return
        ch = member.guild.get_channel(cid)
        if ch:
            try:
                msg = await ch.send(f"👋 {member.mention}")
                await msg.delete(delay=3)
            except discord.Forbidden:
                pass


async def setup(bot: commands.Bot):
    await bot.add_cog(Giveaway(bot))
