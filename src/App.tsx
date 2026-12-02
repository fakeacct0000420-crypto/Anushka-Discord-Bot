import { useEffect, useRef, useState } from "react";
import {
  Shield,
  AlertTriangle,
  Siren,
  Music,
  Coins,
  Gamepad2,
  Heart,
  Wrench,
  Gift,
  Sparkles,
  Check,
  Copy,
  Search,
  ArrowUpRight,
  Terminal,
} from "lucide-react";
import MorphOrb from "@/components/ui/ai-thiking-orb-and-input";

interface BotStats {
  guilds?: number;
  totalWarnings?: number;
  totalStrikes?: number;
  antinukeEvents?: number;
}

type NavTab = "overview" | "modules" | "strikes" | "commands";
type CmdCategory =
  | "all"
  | "moderation"
  | "automod"
  | "economy"
  | "fun"
  | "social"
  | "utility"
  | "music"
  | "giveaway";

const INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1558027236291121163&permissions=8&scope=bot%20applications.commands";
const GITHUB_URL =
  "https://github.com/fakeacct0000420-crypto/Anushka-Discord-Bot";

interface CmdDef {
  cmd: string;
  cat: Exclude<CmdCategory, "all">;
  tier?: "STAFF" | "MOD" | "ECO" | "FUN" | "SOCIAL" | "UTIL" | "MUSIC";
  desc: string;
  args: string[];
}

const COMMANDS: CmdDef[] = [
  // Moderation
  { cmd: "/kick", cat: "moderation", tier: "MOD", desc: "Kick a member from the server with audit log reason.", args: ["@member", "reason"] },
  { cmd: "/ban", cat: "moderation", tier: "MOD", desc: "Permanently ban a member and purge recent messages.", args: ["@member", "reason"] },
  { cmd: "/unban", cat: "moderation", tier: "MOD", desc: "Revoke an active ban by user ID.", args: ["user_id"] },
  { cmd: "/timeout", cat: "moderation", tier: "MOD", desc: "Apply a native Discord timeout duration.", args: ["@member", "minutes"] },
  { cmd: "/untimeout", cat: "moderation", tier: "MOD", desc: "Remove an active timeout early.", args: ["@member"] },
  { cmd: "/purge", cat: "moderation", tier: "MOD", desc: "Bulk-delete recent messages in the current channel.", args: ["amount"] },
  { cmd: "/setmodrole", cat: "moderation", tier: "STAFF", desc: "Bind the MongoDB Moderator role for this server.", args: ["@role"] },
  { cmd: "/setmusicrole", cat: "moderation", tier: "STAFF", desc: "Bind the MongoDB DJ / Music role for this server.", args: ["@role"] },
  { cmd: "/antinukestatus", cat: "moderation", tier: "STAFF", desc: "Check 60s AntiNuke shield thresholds & state.", args: [] },

  // AutoMod
  { cmd: "/warn", cat: "automod", tier: "MOD", desc: "Issue an encrypted warning and trigger 5-tier escalation.", args: ["@member", "reason"] },
  { cmd: "/strikes", cat: "automod", tier: "MOD", desc: "Inspect a member's strike count & decrypted history.", args: ["@member"] },
  { cmd: "/clearstrikes", cat: "automod", tier: "STAFF", desc: "Clear all recorded strikes for a member.", args: ["@member"] },

  // Economy
  { cmd: "/balance", cat: "economy", tier: "ECO", desc: "View your wallet, bank vault, and net worth.", args: ["@member?"] },
  { cmd: "/daily", cat: "economy", tier: "ECO", desc: "Claim your 24h daily cash reward ($900–$1,500).", args: [] },
  { cmd: "/beg", cat: "economy", tier: "ECO", desc: "Beg for spare change with a 30s cooldown.", args: [] },
  { cmd: "/work", cat: "economy", tier: "ECO", desc: "Work a shift to earn cash into your wallet.", args: [] },
  { cmd: "/deposit", cat: "economy", tier: "ECO", desc: "Deposit wallet cash into your protected bank.", args: ["amount|all"] },
  { cmd: "/withdraw", cat: "economy", tier: "ECO", desc: "Withdraw cash from your bank into your wallet.", args: ["amount|all"] },
  { cmd: "/pay", cat: "economy", tier: "ECO", desc: "Transfer cash from your wallet to another user.", args: ["@member", "amount"] },
  { cmd: "/rob", cat: "economy", tier: "ECO", desc: "Attempt a risky heist on another user's wallet.", args: ["@member"] },
  { cmd: "/leaderboard", cat: "economy", tier: "ECO", desc: "Display the top 10 richest users across net worth.", args: [] },
  { cmd: "/slots", cat: "economy", tier: "ECO", desc: "Spin the 3-reel slot machine for up to 5x payout.", args: ["bet"] },
  { cmd: "/dice", cat: "economy", tier: "ECO", desc: "Roll dice head-to-head against the house.", args: ["bet"] },
  { cmd: "/ecocoinflip", cat: "economy", tier: "ECO", desc: "Wager cash on heads or tails.", args: ["side", "bet"] },
  { cmd: "/blackjack", cat: "economy", tier: "ECO", desc: "Play a quick hand of Blackjack against the dealer.", args: ["bet"] },

  // Fun & Games
  { cmd: "/8ball", cat: "fun", tier: "FUN", desc: "Ask the magic 8-ball a yes/no question.", args: ["question"] },
  { cmd: "/rps", cat: "fun", tier: "FUN", desc: "Play interactive button-based Rock Paper Scissors.", args: [] },
  { cmd: "/coinflip", cat: "fun", tier: "FUN", desc: "Flip a fair coin.", args: [] },
  { cmd: "/rate", cat: "fun", tier: "FUN", desc: "Rate anything out of 100.", args: ["thing"] },
  { cmd: "/aura", cat: "fun", tier: "FUN", desc: "Check a member's deterministic aura score.", args: ["@member?"] },
  { cmd: "/rizz", cat: "fun", tier: "FUN", desc: "Measure someone's rizz percentage.", args: ["@member?"] },
  { cmd: "/roast", cat: "fun", tier: "FUN", desc: "Drop a lighthearted roast on a member.", args: ["@member?"] },
  { cmd: "/math", cat: "fun", tier: "FUN", desc: "Safely evaluate arithmetic expressions.", args: ["expression"] },
  { cmd: "/asciify", cat: "fun", tier: "FUN", desc: "Render short text inside a clean ASCII banner.", args: ["text"] },

  // Social & Family
  { cmd: "/hug", cat: "social", tier: "SOCIAL", desc: "Send a warm hug embed to a member.", args: ["@member"] },
  { cmd: "/kiss", cat: "social", tier: "SOCIAL", desc: "Kiss another member.", args: ["@member"] },
  { cmd: "/cuddle", cat: "social", tier: "SOCIAL", desc: "Cuddle another member.", args: ["@member"] },
  { cmd: "/pat", cat: "social", tier: "SOCIAL", desc: "Pat another member.", args: ["@member"] },
  { cmd: "/bite", cat: "social", tier: "SOCIAL", desc: "Playfully bite another member.", args: ["@member"] },
  { cmd: "/highfive", cat: "social", tier: "SOCIAL", desc: "High-five another member.", args: ["@member"] },
  { cmd: "/handhold", cat: "social", tier: "SOCIAL", desc: "Hold hands with another member.", args: ["@member"] },
  { cmd: "/baka", cat: "social", tier: "SOCIAL", desc: "Call a member a baka.", args: ["@member"] },
  { cmd: "/marry", cat: "social", tier: "SOCIAL", desc: "Marry another member (persisted in MongoDB).", args: ["@member"] },
  { cmd: "/divorce", cat: "social", tier: "SOCIAL", desc: "End your current marriage.", args: [] },
  { cmd: "/adopt", cat: "social", tier: "SOCIAL", desc: "Adopt a member into your family tree.", args: ["@member"] },
  { cmd: "/family", cat: "social", tier: "SOCIAL", desc: "Inspect your partner and adopted family.", args: ["@member?"] },

  // Utility & Info
  { cmd: "/about", cat: "utility", tier: "UTIL", desc: "View Anushka stats, module count, and dashboard link.", args: [] },
  { cmd: "/ping", cat: "utility", tier: "UTIL", desc: "Check live Discord gateway latency in ms.", args: [] },
  { cmd: "/avatar", cat: "utility", tier: "UTIL", desc: "Display a member's full-resolution avatar.", args: ["@member?"] },
  { cmd: "/banner", cat: "utility", tier: "UTIL", desc: "Fetch a user's profile banner.", args: ["@member?"] },
  { cmd: "/userinfo", cat: "utility", tier: "UTIL", desc: "Show account creation, join date, ID, and top role.", args: ["@member?"] },
  { cmd: "/serverinfo", cat: "utility", tier: "UTIL", desc: "Show member, channel, role, and owner info.", args: [] },
  { cmd: "/base64", cat: "utility", tier: "UTIL", desc: "Encode or decode Base64 strings.", args: ["encode|decode", "text"] },
  { cmd: "/color", cat: "utility", tier: "UTIL", desc: "Inspect a hex color with RGB and integer values.", args: ["#hex"] },
  { cmd: "/tags", cat: "utility", tier: "UTIL", desc: "Create, list, fetch, or delete custom server tags.", args: ["name"] },
  { cmd: "/timezone", cat: "utility", tier: "UTIL", desc: "Save or view your UTC timezone offset.", args: ["offset?"] },

  // Music
  { cmd: "/play", cat: "music", tier: "MUSIC", desc: "Stream audio from YouTube/search via yt-dlp.", args: ["query"] },
  { cmd: "/skip", cat: "music", tier: "MUSIC", desc: "Skip to the next track in the queue.", args: [] },
  { cmd: "/pause", cat: "music", tier: "MUSIC", desc: "Pause current voice playback.", args: [] },
  { cmd: "/resume", cat: "music", tier: "MUSIC", desc: "Resume paused voice playback.", args: [] },
  { cmd: "/stop", cat: "music", tier: "MUSIC", desc: "Stop music and clear the guild queue.", args: [] },
  { cmd: "/queue", cat: "music", tier: "MUSIC", desc: "Display the upcoming track queue.", args: [] },
  { cmd: "/loop", cat: "music", tier: "MUSIC", desc: "Toggle single-track loop mode.", args: [] },
  { cmd: "/volume", cat: "music", tier: "MUSIC", desc: "Adjust voice stream volume (0–100).", args: ["level"] },

  // Giveaway & Management
  { cmd: "/giveaway start", cat: "giveaway", tier: "MOD", desc: "Launch an interactive button-entry giveaway.", args: ["minutes", "prize"] },
  { cmd: "/giveaway end", cat: "giveaway", tier: "MOD", desc: "Conclude an active giveaway and pick a winner.", args: ["message_id"] },
  { cmd: "/giveaway reroll", cat: "giveaway", tier: "MOD", desc: "Reroll a winner from recorded entries.", args: ["message_id"] },
  { cmd: "/pingonjoin setup", cat: "giveaway", tier: "MOD", desc: "Auto-ping and clean up new member joins in a channel.", args: ["#channel"] },
];

const STRIKE_LADDER = [
  {
    tier: 1,
    badge: "Strike 1",
    badgeClass: "bg-amber-400/10 text-amber-300 border-amber-400/25",
    title: "DM Warning",
    desc: "Official warning sent directly to the user's inbox.",
    detail: "Reason string encrypted with AES-256-GCM before persisting to MongoDB.",
  },
  {
    tier: 2,
    badge: "Strike 2",
    badgeClass: "bg-[#22347d]/25 text-[#a8c5f2] border-[#5578d0]/35",
    title: "15-Minute Timeout",
    desc: "Native Discord timeout — cool down period.",
    detail: "Restricts messaging, reactions, and voice join for 15 minutes.",
  },
  {
    tier: 3,
    badge: "Strike 3",
    badgeClass: "bg-orange-400/10 text-orange-300 border-orange-400/25",
    title: "12-Hour Timeout",
    desc: "Severe final warning before permanent action.",
    detail: "12-hour native Discord lock + moderator log channel alert.",
  },
  {
    tier: 4,
    badge: "Strike 4",
    badgeClass: "bg-red-400/10 text-red-300 border-red-400/25",
    title: "Server Kick",
    desc: "User is removed. They may rejoin if allowed.",
    detail: "Verifies role hierarchy via Members Intent before executing kick.",
  },
  {
    tier: 5,
    badge: "Strike 5+",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    title: "Permanent Ban",
    desc: "No appeal. Logged and banned permanently.",
    detail: "Final escalation tier — permanent guild ban recorded in audit log.",
  },
];

function HeroWaveCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      t += 0.008;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const baseY = h * (0.45 + i * 0.14);
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const y =
            baseY +
            Math.sin(x * 0.004 + t + i * 1.4) * 28 +
            Math.cos(x * 0.002 - t * 0.7) * 18;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseY - 40, 0, h);
        grad.addColorStop(0, `rgba(34, 52, 125, ${0.14 - i * 0.03})`);
        grad.addColorStop(1, "rgba(10, 10, 10, 0)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
    />
  );
}

export default function App() {
  const [stats, setStats] = useState<BotStats | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [cmdCat, setCmdCat] = useState<CmdCategory>("all");
  const [search, setSearch] = useState("");
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [selectedStrike, setSelectedStrike] = useState<number>(1);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.guilds === "number") setStats(data);
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      showToast(`Copied ${cmd}`);
      window.setTimeout(() => setCopiedCmd(null), 1500);
    } catch {
      showToast(`Command: ${cmd}`);
    }
  };

  const scrollToSection = (tab: NavTab) => {
    setActiveTab(tab);
    const el = document.getElementById(`section-${tab}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleAskAnushka = async (query: string): Promise<string> => {
    const q = query.toLowerCase();
    if (q.includes("strike") || q.includes("warn")) {
      return "5-tier escalation: 1st DM warn, 2nd 15m timeout, 3rd 12h timeout, 4th kick, 5th permanent ban.";
    }
    if (q.includes("eco") || q.includes("bal") || q.includes("slot") || q.includes("bj")) {
      return "Economy includes /balance, /daily, /work, /beg, /rob, /pay, /leaderboard, plus /slots, /dice, and /blackjack.";
    }
    if (q.includes("music") || q.includes("play") || q.includes("dj")) {
      return "Use /play, /skip, /pause, /resume, /queue, /loop, and /volume. Bind DJ access with /setmusicrole.";
    }
    if (q.includes("nuke") || q.includes("raid")) {
      return "AntiNuke monitors mass bans, kicks, channel/role deletions, and webhooks in a 60s window.";
    }
    if (q.includes("stat") || q.includes("server")) {
      return stats
        ? `Tracking ${stats.guilds ?? 0} server(s), ${stats.totalWarnings ?? 0} warnings, and ${stats.antinukeEvents ?? 0} antinuke events.`
        : "Anushka runs 9 cogs with 71+ operational commands and AES-256-GCM encrypted logs.";
    }
    return "Anushka powers Moderation, AntiNuke, Economy, Casino, Fun, Social, Giveaways, Utility, and Music.";
  };

  const filteredCommands = COMMANDS.filter((item) => {
    const matchCat = cmdCat === "all" || item.cat === cmdCat;
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.cmd.toLowerCase().includes(q) ||
      item.desc.toLowerCase().includes(q) ||
      item.cat.toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  const tierBadgeClass = (tier?: CmdDef["tier"]) => {
    if (tier === "STAFF") return "text-[#ff8a8a] border-[#ff5a5a]/35 bg-[#ff5a5a]/10";
    if (tier === "ECO") return "text-[#ffd88a] border-[#ffc45c]/35 bg-[#ffc45c]/10";
    return "text-[#a8c5f2] border-[#5578d0]/35 bg-[#22347d]/20";
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0a0a0a] text-[#ededed]">
      {/* FLOATING COBALT-OBSIDIAN NAV PILL */}
      <header className="sticky top-4 z-50 mx-auto max-w-[1040px] px-4">
        <nav
          aria-label="Primary navigation"
          className="glass-dock flex flex-wrap items-center justify-between gap-3 rounded-full px-4 py-2"
        >
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 overflow-hidden rounded-full border border-[#5578d0]/60">
              <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
            </div>
            <span className="font-display text-sm font-semibold tracking-tight text-white">
              Anushka
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#22347d]/50 bg-[#22347d]/20 px-2.5 py-0.5 text-[11px] font-medium text-[#a8c5f2] sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5578d0]" />
              Online
            </span>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "modules", label: "Modules" },
                { id: "strikes", label: "Strikes" },
                { id: "commands", label: "Commands" },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => scrollToSection(t.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[#22347d]/35 text-white shadow-[inset_0_1px_0_rgba(168,197,242,0.18)]"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}

            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-heist-primary ml-1 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-white"
            >
              <span>Invite</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </nav>
      </header>

      {/* HERO WITH ANIMATED WAVE CANVAS */}
      <section
        id="section-overview"
        className="relative flex min-h-[72vh] flex-col items-center justify-center overflow-hidden px-6 pt-20 pb-16 text-center"
      >
        <HeroWaveCanvas />
        <div className="pointer-events-none absolute top-10 left-1/2 h-[340px] w-[620px] -translate-x-1/2 rounded-full bg-[#22347d]/20 blur-[90px]" />

        <div className="relative z-10 mx-auto max-w-3xl">
          <div className="mx-auto mb-6 h-24 w-24 overflow-hidden rounded-full border-2 border-[#5578d0]/60 shadow-[0_0_45px_rgba(34,52,125,0.55)]">
            <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
          </div>

          <h1 className="font-display mb-4 text-[clamp(34px,6vw,58px)] leading-[0.98] font-semibold tracking-[-0.055em] text-[#ededed]">
            Enhance your server
            <br />
            <span className="font-light italic text-[#a8c5f2]">with Anushka</span>
          </h1>

          <p className="mx-auto mb-8 max-w-lg text-sm text-slate-400 sm:text-base">
            9 operational cogs · 71+ commands · AES-256-GCM encrypted moderation,
            economy, casino, social, giveaways, and music.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-heist-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-white"
            >
              Invite to Discord
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => scrollToSection("commands")}
              className="btn-heist-glass inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-slate-200 transition"
            >
              <Terminal className="h-4 w-4 text-[#a8c5f2]" />
              View Commands
            </button>
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto max-w-[1040px] px-5 pb-24">
        {/* STATS ROW (Heist Metallic Numerals) */}
        <section className="mb-16 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { num: String(stats?.guilds ?? 9), label: stats ? "Active Servers" : "Active Cogs" },
            { num: "71+", label: "Commands" },
            { num: "5", label: "Strike Tiers" },
            { num: "60s", label: "AntiNuke Window" },
          ].map((s) => (
            <div key={s.label} className="heist-card rounded-[22px] p-6 text-center">
              <div className="font-display heist-stat-num text-[clamp(32px,4.5vw,44px)] font-semibold tabular-nums">
                {s.num}
              </div>
              <div className="mt-1 text-xs font-medium tracking-wide text-slate-400">
                {s.label}
              </div>
            </div>
          ))}
        </section>

        {/* INTERACTIVE ASK ANUSHKA ORB */}
        <section className="mb-16">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="heist-eyebrow px-3 py-1 font-medium">Interactive AI</span>
              <h2 className="font-display text-xl font-semibold tracking-tight text-white">
                Ask Anushka
              </h2>
            </div>
            <span className="text-xs text-slate-400">
              Type <code className="text-[#a8c5f2]">strikes</code>,{" "}
              <code className="text-[#a8c5f2]">economy</code>, or{" "}
              <code className="text-[#a8c5f2]">antinuke</code> &amp; press Enter
            </span>
          </div>

          <div className="heist-card overflow-hidden rounded-[26px]">
            <MorphOrb forceMotion onSubmit={handleAskAnushka} minThinkMs={2200} />
          </div>
        </section>

        {/* MODULES GRID */}
        <section id="section-modules" className="mb-16 scroll-mt-24">
          <div className="mb-6 flex items-center gap-3">
            <span className="heist-eyebrow px-3 py-1 font-medium">Architecture</span>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Everything your server needs
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { icon: Shield, title: "Moderation", desc: "Kick, ban, unban, native timeouts, purge, and MongoDB role bindings." },
              { icon: AlertTriangle, title: "AutoMod & Strikes", desc: "5-tier automatic escalation with AES-256-GCM encrypted reason logs." },
              { icon: Siren, title: "AntiNuke Shield", desc: "Rolling 60s protection against mass bans, kicks, deletions, and webhooks." },
              { icon: Coins, title: "Economy & Casino", desc: "Wallet/bank vault, daily, work, rob, leaderboard, slots, dice, and blackjack." },
              { icon: Gamepad2, title: "Fun & Mini-Games", desc: "Interactive button RPS, 8-ball, safe math evaluator, aura, rizz, and roasts." },
              { icon: Heart, title: "Social & Family", desc: "Roleplay actions plus persistent marriage & adoption trees in MongoDB." },
              { icon: Wrench, title: "Utility & Tags", desc: "Base64, hex color inspector, custom server tags, user/server info, and timezones." },
              { icon: Music, title: "Music Playback", desc: "yt-dlp streaming, per-guild queues, loop, volume, and DJ role checks." },
              { icon: Gift, title: "Giveaways & Joins", desc: "Button-entry timed giveaways, rerolls, and auto ping-on-join channels." },
            ].map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="heist-card rounded-[24px] p-6">
                  <div className="mb-4 inline-flex rounded-[14px] border border-[#22347d]/40 bg-[#22347d]/20 p-2.5 text-[#a8c5f2]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display mb-1.5 text-base font-semibold text-white">
                    {mod.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-400">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* STRIKE ESCALATION LADDER */}
        <section id="section-strikes" className="mb-16 scroll-mt-24">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="heist-eyebrow px-3 py-1 font-medium">AutoMod</span>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                Strike Escalation Ladder
              </h2>
            </div>
            <span className="text-xs text-slate-400">Click any tier to inspect</span>
          </div>

          <div className="heist-card rounded-[24px] p-4 sm:p-6">
            {STRIKE_LADDER.map((tier) => {
              const active = selectedStrike === tier.tier;
              return (
                <button
                  key={tier.badge}
                  type="button"
                  onClick={() => setSelectedStrike(tier.tier)}
                  className={`mb-1.5 flex w-full flex-col gap-2 rounded-2xl px-4 py-3 text-left transition last:mb-0 ${
                    active ? "bg-[#22347d]/20 ring-1 ring-[#5578d0]/35" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex w-full items-center gap-4">
                    <span
                      className={`min-w-[82px] rounded-full border px-2.5 py-1 text-center text-[11px] font-semibold tabular-nums ${tier.badgeClass}`}
                    >
                      {tier.badge}
                    </span>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-white">{tier.title}</div>
                      <div className="text-xs text-slate-400">{tier.desc}</div>
                    </div>
                  </div>
                  {active && (
                    <div className="pl-[98px] text-xs text-[#a8c5f2]">{tier.detail}</div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* HEIST-STYLE COMMANDS BROWSER */}
        <section id="section-commands" className="mb-16 scroll-mt-24">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                {COMMANDS.length} Commands · 8 Categories
              </span>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
                Commands
              </h2>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search commands…"
                className="w-full rounded-[14px] border border-[#22347d]/35 bg-[#0d0c1e]/50 py-2.5 pr-4 pl-10 text-xs text-white placeholder:text-slate-500 focus:border-[#5578d0] focus:outline-none"
              />
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="mb-6 flex flex-wrap gap-1.5">
            {(
              [
                "all",
                "moderation",
                "automod",
                "economy",
                "fun",
                "social",
                "utility",
                "music",
                "giveaway",
              ] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCmdCat(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                  cmdCat === cat
                    ? "bg-[#22347d] text-white shadow-[0_0_16px_rgba(34,52,125,0.5)]"
                    : "border border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-[#22347d]/50 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* 3-Column Command Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCommands.map((item) => {
              const isCopied = copiedCmd === item.cmd;
              return (
                <div
                  key={item.cmd}
                  className="heist-card flex flex-col justify-between rounded-[22px] p-5"
                >
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-white">
                        {item.cmd}
                      </span>
                      {item.tier && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-wider uppercase ${tierBadgeClass(
                            item.tier
                          )}`}
                        >
                          {item.tier}
                        </span>
                      )}
                    </div>
                    <p className="mb-4 text-xs leading-relaxed text-slate-400">
                      {item.desc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                    <div className="flex flex-wrap gap-1">
                      {item.args.length > 0 ? (
                        item.args.map((arg) => (
                          <span
                            key={arg}
                            className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-300"
                          >
                            {arg}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-slate-500">no args</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => copyCommand(item.cmd)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        isCopied
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                          : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-[#5578d0]/50 hover:text-white"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="heist-card flex flex-wrap items-center justify-between gap-4 rounded-[26px] px-6 py-5 text-xs text-slate-400">
          <span>Anushka Discord Bot · Built by fakeacct0000420-crypto</span>
          <div className="flex items-center gap-4">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#a8c5f2] hover:underline"
            >
              GitHub
            </a>
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#a8c5f2] hover:underline"
            >
              Invite Bot
            </a>
          </div>
        </footer>
      </main>

      {toast && (
        <div className="glass-dock fixed bottom-6 left-1/2 z-50 flex animate-[toast-pop_0.2s_ease-out_both] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-white">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
