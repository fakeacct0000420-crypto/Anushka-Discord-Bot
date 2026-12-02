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
  Check,
  Copy,
  Search,
  ArrowUpRight,
  Terminal,
  Sparkles,
  Disc3,
} from "lucide-react";
import MorphOrb from "@/components/ui/ai-thiking-orb-and-input";
import {
  CATEGORIES,
  COMMANDS,
  type CmdCategory,
  type CmdDef,
} from "@/data/commands";

interface BotStats {
  guilds?: number;
  totalWarnings?: number;
  totalStrikes?: number;
  antinukeEvents?: number;
}

type NavTab = "overview" | "modules" | "strikes" | "commands";

const INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1558027236291121163&permissions=8&scope=bot%20applications.commands";
const GITHUB_URL =
  "https://github.com/fakeacct0000420-crypto/Anushka-Discord-Bot";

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
    badgeClass: "bg-[#8B0D1A]/30 text-[#fca5a5] border-red-500/35",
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
    badgeClass: "bg-red-500/15 text-red-300 border-red-500/35",
    title: "Server Kick",
    desc: "User is removed. They may rejoin if allowed.",
    detail: "Verifies role hierarchy via Members Intent before executing kick.",
  },
  {
    tier: 5,
    badge: "Strike 5+",
    badgeClass: "bg-[#8B0D1A]/45 text-[#F5F2ED] border-red-400/45",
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
        const baseY = h * (0.48 + i * 0.13);
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const y =
            baseY +
            Math.sin(x * 0.004 + t + i * 1.4) * 26 +
            Math.cos(x * 0.002 - t * 0.7) * 16;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, baseY - 40, 0, h);
        grad.addColorStop(0, `rgba(139, 13, 26, ${0.22 - i * 0.05})`);
        grad.addColorStop(1, "rgba(11, 11, 11, 0)");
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
    if (q.includes("spotify") || q.includes("music") || q.includes("play") || q.includes("youtube")) {
      return "Music supports both Spotify links and YouTube search via yt-dlp + FFmpeg + Davey voice E2EE.";
    }
    if (q.includes("eco") || q.includes("bal") || q.includes("slot") || q.includes("bj")) {
      return "Economy includes /balance, /daily, /work, /beg, /rob, /pay, /leaderboard, /slots, /dice, and /blackjack.";
    }
    if (q.includes("nuke") || q.includes("raid")) {
      return "AntiNuke monitors mass bans, kicks, channel/role deletions, and webhooks in a 60s window.";
    }
    if (q.includes("stat") || q.includes("server")) {
      return stats
        ? `Tracking ${stats.guilds ?? 0} server(s), ${stats.totalWarnings ?? 0} warnings, and ${stats.antinukeEvents ?? 0} antinuke events.`
        : "Anushka runs 12 cogs across 16 categories with 485 command slots and AES-256-GCM encryption.";
    }
    return "Anushka powers Moderation, AntiNuke, Spotify+YouTube Music, Economy, Games, Social, Giveaways, and Utility.";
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
    if (tier === "STAFF") return "text-[#fca5a5] border-red-500/40 bg-[#8B0D1A]/35";
    if (tier === "PREMIUM") return "text-[#ffd88a] border-amber-400/35 bg-amber-400/10";
    if (tier === "ECO") return "text-[#F5F2ED] border-[#F5F2ED]/20 bg-[#F5F2ED]/10";
    return "text-red-300 border-red-500/30 bg-[#8B0D1A]/20";
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B0B0B] text-[#F5F2ED]">
      {/* FLOATING BLACK & CRIMSON GLASS NAV PILL */}
      <header className="sticky top-4 z-50 mx-auto max-w-[1060px] px-4">
        <nav
          aria-label="Primary navigation"
          className="glass-dock flex flex-wrap items-center justify-between gap-3 rounded-full px-4 py-2"
        >
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 overflow-hidden rounded-full border border-red-500/60">
              <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
            </div>
            <span className="font-display text-sm font-semibold tracking-tight text-[#F5F2ED]">
              Anushka
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#8B0D1A]/60 bg-[#8B0D1A]/25 px-2.5 py-0.5 text-[11px] font-medium text-red-200 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
              Operational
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
                      ? "bg-[#dc2626] text-[#F5F2ED] shadow-[0_0_18px_rgba(220,38,38,0.45)]"
                      : "text-stone-400 hover:bg-white/[0.05] hover:text-[#F5F2ED]"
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
              className="btn-heist-primary ml-1 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-medium text-[#F5F2ED]"
            >
              <span>Invite</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </nav>
      </header>

      {/* HERO WITH CRIMSON ORB & WAVE CANVAS */}
      <section
        id="section-overview"
        className="relative flex min-h-[72vh] flex-col items-center justify-center overflow-hidden px-6 pt-20 pb-16 text-center"
      >
        <HeroWaveCanvas />
        {/* Editorial Crimson Sun / Orb Glow behind Hero (from Image 1 & 2) */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8B0D1A]/35 blur-[85px]" />

        <div className="relative z-10 mx-auto max-w-3xl">
          <div className="mx-auto mb-6 h-24 w-24 animate-[pulse-glow_3s_ease-in-out_infinite] overflow-hidden rounded-full border-2 border-red-500/70">
            <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
          </div>

          <h1 className="font-display mb-4 text-[clamp(36px,6.2vw,60px)] leading-[0.98] font-semibold tracking-[-0.05em] text-[#F5F2ED]">
            Enhance your server
            <br />
            <span className="font-light italic text-red-400">with Anushka</span>
          </h1>

          <p className="mx-auto mb-8 max-w-lg text-sm text-stone-400 sm:text-base">
            12 operational cogs · 16 categories · Spotify &amp; YouTube voice
            streaming, AES-256-GCM encrypted moderation, economy, and games.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-heist-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-[#F5F2ED]"
            >
              Invite to Discord
              <ArrowUpRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => scrollToSection("commands")}
              className="btn-heist-glass inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-[#F5F2ED] transition"
            >
              <Terminal className="h-4 w-4 text-red-400" />
              View Commands
            </button>
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto max-w-[1060px] px-5 pb-24">
        {/* BENTO STATS ROW (Black / Crimson / Off-White) */}
        <section className="mb-16 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { num: String(stats?.guilds ?? 12), label: stats ? "Active Servers" : "Operational Cogs" },
            { num: "485", label: "Command Catalog" },
            { num: "16", label: "Categories" },
            { num: "Spotify+YT", label: "Voice Engine" },
          ].map((s) => (
            <div key={s.label} className="heist-card rounded-[22px] p-6 text-center">
              <div className="font-display heist-stat-num text-[clamp(26px,4vw,40px)] font-semibold tabular-nums">
                {s.num}
              </div>
              <div className="mt-1 text-xs font-medium tracking-wide text-stone-400">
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
              <h2 className="font-display flex items-center gap-2 text-xl font-semibold tracking-tight text-[#F5F2ED]">
                <Sparkles className="h-4 w-4 text-red-400" />
                Ask Anushka
              </h2>
            </div>
            <span className="text-xs text-stone-400">
              Type <code className="text-red-300">spotify</code>,{" "}
              <code className="text-red-300">strikes</code>, or{" "}
              <code className="text-red-300">economy</code> &amp; press Enter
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
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED]">
              Everything your server needs
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { icon: Disc3, title: "Spotify + YouTube Music", desc: "Resolves Spotify links via oEmbed and streams via yt-dlp + FFmpeg + Davey E2EE." },
              { icon: Shield, title: "Moderation", desc: "Kick, ban, unban, native timeouts, purge, and MongoDB role bindings." },
              { icon: AlertTriangle, title: "AutoMod & Strikes", desc: "5-tier automatic escalation with AES-256-GCM encrypted reason logs." },
              { icon: Siren, title: "AntiNuke Shield", desc: "Rolling 60s protection against mass bans, kicks, deletions, and webhooks." },
              { icon: Coins, title: "Economy & Casino", desc: "Wallet/bank vault, daily, work, rob, leaderboard, slots, dice, and blackjack." },
              { icon: Gamepad2, title: "Fun & Mini-Games", desc: "Interactive button RPS, 8-ball, snake, cookie, tictactoe, and safe math." },
              { icon: Heart, title: "Social & Family", desc: "Roleplay actions plus persistent marriage & adoption trees in MongoDB." },
              { icon: Wrench, title: "Utility & Customize", desc: "Base64, hex color inspector, custom tags, settings, and server themes." },
              { icon: Gift, title: "Giveaways & Joins", desc: "Button-entry timed giveaways, rerolls, and auto ping-on-join channels." },
            ].map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="heist-card rounded-[24px] p-6">
                  <div className="mb-4 inline-flex rounded-[14px] border border-[#8B0D1A]/50 bg-[#8B0D1A]/20 p-2.5 text-red-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display mb-1.5 text-base font-semibold text-[#F5F2ED]">
                    {mod.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-stone-400">{mod.desc}</p>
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
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED]">
                Strike Escalation Ladder
              </h2>
            </div>
            <span className="text-xs text-stone-400">Click any tier to inspect</span>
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
                    active ? "bg-[#8B0D1A]/20 ring-1 ring-red-500/40" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex w-full items-center gap-4">
                    <span
                      className={`min-w-[82px] rounded-full border px-2.5 py-1 text-center text-[11px] font-semibold tabular-nums ${tier.badgeClass}`}
                    >
                      {tier.badge}
                    </span>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-[#F5F2ED]">{tier.title}</div>
                      <div className="text-xs text-stone-400">{tier.desc}</div>
                    </div>
                  </div>
                  {active && (
                    <div className="pl-[98px] text-xs text-red-300">{tier.detail}</div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 16-CATEGORY HEIST COMMANDS BROWSER */}
        <section id="section-commands" className="mb-16 scroll-mt-24">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                485 Commands · 16 Categories
              </span>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[#F5F2ED]">
                Commands
              </h2>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 485 commands across 16 categories…"
                className="w-full rounded-[14px] border border-[#8B0D1A]/45 bg-[#120c0d]/80 py-2.5 pr-4 pl-10 text-xs text-[#F5F2ED] placeholder:text-stone-500 focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {/* All 16 Category Filter Tabs */}
          <div className="mb-6 flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCmdCat(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  cmdCat === cat.id
                    ? "bg-[#dc2626] text-[#F5F2ED] shadow-[0_0_16px_rgba(220,38,38,0.45)]"
                    : "border border-white/[0.08] bg-white/[0.02] text-stone-400 hover:border-red-500/45 hover:text-[#F5F2ED]"
                }`}
              >
                <span>{cat.label}</span>
                <span className="text-[10px] opacity-70 tabular-nums">{cat.count}</span>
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
                      <span className="font-mono text-sm font-semibold text-[#F5F2ED]">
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
                    <p className="mb-4 text-xs leading-relaxed text-stone-400">
                      {item.desc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                    <div className="flex flex-wrap gap-1">
                      {item.args.length > 0 ? (
                        item.args.map((arg) => (
                          <span
                            key={arg}
                            className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-stone-300"
                          >
                            {arg}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-stone-500">no args</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => copyCommand(item.cmd)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                        isCopied
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
                          : "border-white/[0.09] bg-white/[0.03] text-stone-300 hover:border-red-500/50 hover:text-[#F5F2ED]"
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

        {/* COLOR PALETTE & FOOTER */}
        <footer className="heist-card flex flex-wrap items-center justify-between gap-4 rounded-[26px] px-6 py-5 text-xs text-stone-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-white/20 bg-[#0B0B0B]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#8B0D1A]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#F5F2ED]" />
            </span>
            <span>Anushka Discord Bot · Black · Crimson Red · Off White</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-300 hover:underline"
            >
              GitHub
            </a>
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-300 hover:underline"
            >
              Invite Bot
            </a>
          </div>
        </footer>
      </main>

      {toast && (
        <div className="glass-dock fixed bottom-6 left-1/2 z-50 flex animate-[toast-pop_0.2s_ease-out_both] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-[#F5F2ED]">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
