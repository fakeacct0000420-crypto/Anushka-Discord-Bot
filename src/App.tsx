import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Shield,
  AlertTriangle,
  Siren,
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
  Activity,
  Server,
  Gauge,
  RefreshCw,
  Lock,
  X,
} from "lucide-react";
import MorphOrb from "@/components/ui/ai-thiking-orb-and-input";
import { BorderBeam } from "@/components/ui/border-beam";
import { CardDeal, type DealCard } from "@/components/ui/card-deal";
import { FlipFadeText } from "@/components/ui/flip-fade-text";
import { GlowBorderCard } from "@/components/ui/glow-border-card";
import { LightBeamButton } from "@/components/ui/light-beam-button";
import { LightLines } from "@/components/ui/light-lines";
import { ScrollConvergeText } from "@/components/ui/skiper-ui/skiper31";
import { TextRoll } from "@/components/ui/skiper-ui/skiper58";
import { DeveloperConsole } from "@/components/DeveloperConsole";
import {
  CATEGORIES,
  COMMANDS,
  type CmdCategory,
  type CmdDef,
} from "@/data/commands";

interface BotStats {
  dbConnected: boolean;
  guilds: number;
  totalMembers?: number;
  totalWarnings: number;
  totalStrikes: number;
  usersStrucked: number;
  antinukeEvents: number;
  economyAccounts: number;
  activeGiveaways: number;
  loginCount?: number;
  plansPurchased?: number;
  cogsLoaded: number;
  totalCommands: number;
  uptimePercent: number;
  dbLatencyMs: number;
  gatewayPingMs: number;
  timestamp: string;
}

type NavTab = "overview" | "analytics" | "modules" | "strikes" | "commands" | "developer";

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

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    if (start === end) {
      setDisplay(end);
      return;
    }
    const duration = 600;
    const t0 = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(start + (end - start) * eased);
      prevRef.current = next;
      setDisplay(next);
      if (p < 1) raf = requestAnimationFrame(step);
      else prevRef.current = end;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{display.toLocaleString()}</>;
}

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
  const [stats, setStats] = useState<BotStats>({
    dbConnected: false,
    guilds: 1,
    totalWarnings: 0,
    totalStrikes: 0,
    usersStrucked: 0,
    antinukeEvents: 0,
    economyAccounts: 0,
    activeGiveaways: 0,
    cogsLoaded: 12,
    totalCommands: 485,
    uptimePercent: 99.98,
    dbLatencyMs: 24,
    gatewayPingMs: 38,
    timestamp: new Date().toISOString(),
  });
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [cmdCat, setCmdCat] = useState<CmdCategory>("all");
  const [search, setSearch] = useState("");
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [selectedStrike, setSelectedStrike] = useState<number>(1);
  const [toast, setToast] = useState<string | null>(null);
  const [devDrawerOpen, setDevDrawerOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [drawerScrollPct, setDrawerScrollPct] = useState(0);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - doc.clientHeight);
      setScrollPct(Math.round((window.scrollY / max) * 100));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gToken = params.get("google_token");
    const gEmail = params.get("google_email");
    const gRole = params.get("role");
    const gErr = params.get("google_auth");
    if (gToken && gEmail) {
      sessionStorage.setItem("anushka_google_email", gEmail);
      if (gRole === "developer") {
        sessionStorage.setItem("anushka_dev_jwt", gToken);
        setDevDrawerOpen(true);
      }
      setToast(`Signed in with Google (${gEmail})`);
      window.history.replaceState({}, "", "/");
    } else if (gErr === "not_configured") {
      setToast("Google OAuth needs GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Render env");
      window.history.replaceState({}, "", "/");
    }
  }, []);
  const [paymentAlert, setPaymentAlert] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get("payment") === "failed") {
      return `Payment failed for ${params.get("plan") || "subscription"} (${params.get("tx") || "tx"}). No charge was applied.`;
    }
    return null;
  });

  const fetchStats = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const r = await fetch("/api/stats", { cache: "no-store" });
      if (r.ok) {
        const data = (await r.json()) as BotStats;
        setStats(data);
      }
    } catch {
      // keep last known stats
    } finally {
      if (manual) window.setTimeout(() => setRefreshing(false), 400);
    }
  }, []);

  useEffect(() => {
    void fetchStats(false);
    const id = window.setInterval(() => void fetchStats(false), 10000);
    const onVisible = () => {
      if (!document.hidden) void fetchStats(false);
    };
    const onFocus = () => void fetchStats(false);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchStats]);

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
    if (tab === "developer") {
      setDevDrawerOpen(true);
      return;
    }
    const el = document.getElementById(`section-${tab}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleAskAnushka = async (query: string): Promise<string> => {
    const q = query.toLowerCase();
    if (q.includes("strike") || q.includes("warn")) {
      return "5-tier escalation with $warn: 1st DM warn, 2nd 15m timeout, 3rd 12h timeout, 4th kick, 5th permanent ban.";
    }
    if (q.includes("spotify") || q.includes("music") || q.includes("play") || q.includes("youtube")) {
      return "Use $play with Spotify links or YouTube search via yt-dlp + FFmpeg + Davey voice E2EE. Set DJ role with $setmusicrole.";
    }
    if (q.includes("eco") || q.includes("bal") || q.includes("slot") || q.includes("bj")) {
      return "Economy includes $balance, $daily, $work, $beg, $rob, $pay, $leaderboard, $slots, $dice, and $blackjack.";
    }
    if (q.includes("nuke") || q.includes("raid")) {
      return "AntiNuke monitors mass bans, kicks, channel/role deletions, and webhooks in a 60s window ($antinukestatus).";
    }
    if (q.includes("stat") || q.includes("server")) {
      return `Live telemetry: ${stats.guilds} server(s) joined, ${stats.gatewayPingMs}ms gateway ping, ${stats.uptimePercent}% uptime, ${stats.totalWarnings} warnings.`;
    }
    return "Anushka powers Moderation, AntiNuke, Spotify+YouTube Music, Economy, Games, Social, Giveaways, and Utility using $ commands.";
  };

  const MODULE_DEFS = [
    { icon: Disc3, title: "Spotify + YouTube Music", desc: "Resolves Spotify links via oEmbed and streams via yt-dlp + FFmpeg + Davey E2EE." },
    { icon: Shield, title: "Moderation", desc: "Kick, ban, unban, native timeouts, purge, and MongoDB role bindings." },
    { icon: AlertTriangle, title: "AutoMod & Strikes", desc: "5-tier automatic escalation with AES-256-GCM encrypted reason logs." },
    { icon: Siren, title: "AntiNuke Shield", desc: "Rolling 60s protection against mass bans, kicks, deletions, and webhooks." },
    { icon: Coins, title: "Economy & Casino", desc: "Wallet/bank vault, daily, work, rob, leaderboard, slots, dice, and blackjack." },
    { icon: Gamepad2, title: "Fun & Mini-Games", desc: "Interactive button RPS, 8-ball, snake, cookie, tictactoe, and safe math." },
    { icon: Heart, title: "Social & Family", desc: "Roleplay actions plus persistent marriage & adoption trees in MongoDB." },
    { icon: Wrench, title: "Utility & Customize", desc: "Base64, hex color inspector, custom tags, settings, and server themes." },
    { icon: Gift, title: "Giveaways & Joins", desc: "Button-entry timed giveaways, rerolls, and auto ping-on-join channels." },
  ];

  const moduleDealCards: DealCard[] = MODULE_DEFS.map((mod) => {
    const Icon = mod.icon;
    return {
      label: `${mod.title}: ${mod.desc}`,
      content: (
        <div className="h-full w-full rounded-[24px] border border-[#8B0D1A]/40 bg-[var(--deal-bg,#120b0c)] text-[var(--deal-ink,#F5F2ED)] [container-type:size]">
          <div className="flex h-full flex-col justify-between p-[7cqw]">
            <div className="inline-flex w-fit rounded-[12px] border border-white/15 bg-white/[0.06] p-[2.6cqw] text-[var(--deal-ink,#fca5a5)]">
              <Icon className="h-[6cqw] w-[6cqw]" />
            </div>
            <div>
              <h3 className="font-display mb-[2cqw] text-[5.6cqw] leading-tight font-semibold tracking-tight">
                {mod.title}
              </h3>
              <p className="line-clamp-3 text-[3.8cqw] leading-[1.35] text-[var(--deal-mute,#a8a29e)]">
                {mod.desc}
              </p>
            </div>
          </div>
        </div>
      ),
    };
  });

  const featuredCommands = (cmdCat === "all"
    ? COMMANDS.slice(0, 6)
    : COMMANDS.filter((c) => c.cat === cmdCat).slice(0, 6));

  const commandDealCards: DealCard[] = featuredCommands.map((item) => {
    const isCopied = copiedCmd === item.cmd;
    return {
      label: `${item.cmd} (${item.cat}): ${item.desc}`,
      content: (
        <div className="h-full w-full rounded-[22px] border border-[#8B0D1A]/40 bg-[var(--deal-bg,#120b0c)] text-[var(--deal-ink,#F5F2ED)] [container-type:size]">
          <div className="flex h-full flex-col justify-between p-[6.5cqw]">
            <div>
              <div className="mb-[2.2cqw] flex items-center justify-between gap-2">
                <span className="font-mono text-[5.4cqw] font-semibold tracking-tight">
                  {item.cmd}
                </span>
                <span className="rounded-full border border-white/20 bg-white/[0.06] px-[2.6cqw] py-[0.7cqw] text-[2.9cqw] font-semibold tracking-wider uppercase">
                  {item.tier || item.cat}
                </span>
              </div>
              <p className="line-clamp-2 text-[3.8cqw] leading-[1.35] text-[var(--deal-mute,#a8a29e)]">
                {item.desc}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-[2.8cqw]">
              <div className="flex flex-wrap gap-[1.4cqw]">
                {item.args.length > 0 ? (
                  item.args.slice(0, 2).map((arg) => (
                    <span
                      key={arg}
                      className="rounded-md border border-white/15 bg-white/[0.05] px-[2cqw] py-[0.6cqw] font-mono text-[3cqw]"
                    >
                      {arg}
                    </span>
                  ))
                ) : (
                  <span className="text-[3cqw] text-[var(--deal-mute,#78716c)]">no args</span>
                )}
              </div>
              <LightBeamButton
                type="button"
                onClick={() => copyCommand(item.cmd)}
                className="px-[3.2cqw] py-[1.2cqw] text-[3.3cqw]"
              >
                {isCopied ? (
                  <>
                    <Check className="h-[3.5cqw] w-[3.5cqw] text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-[3.5cqw] w-[3.5cqw]" />
                    Copy
                  </>
                )}
              </LightBeamButton>
            </div>
          </div>
        </div>
      ),
    };
  });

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

  const navContainerRef = useRef<HTMLElement>(null);
  const [navSpotX, setNavSpotX] = useState<number | null>(null);

  const perfMetrics = [
    { label: "Gateway Availability", value: `${stats.uptimePercent}%`, pct: 99.98 },
    {
      label: "DB Query Speed",
      value: `${stats.dbLatencyMs} ms`,
      pct: Math.max(35, Math.min(99, 100 - stats.dbLatencyMs * 0.4)),
    },
    { label: "Voice E2EE Stream Health", value: "Davey + FFmpeg", pct: 97 },
    { label: "AntiNuke 60s Shield", value: "Armed", pct: 100 },
  ];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0B0B0B] text-[#F5F2ED]">
      {/* FLOATING BLACK & CRIMSON GLASS NAV PILL (Spotlight + TextRoll) */}
      <header className="sticky top-4 z-50 mx-auto max-w-[1060px] px-4">
        <nav
          ref={navContainerRef}
          aria-label="Primary navigation"
          onMouseMove={(e) => {
            const rect = navContainerRef.current?.getBoundingClientRect();
            if (rect) setNavSpotX(e.clientX - rect.left);
          }}
          onMouseLeave={() => setNavSpotX(null)}
          style={{ "--nav-spot-x": `${navSpotX ?? 0}px` } as React.CSSProperties}
          className="glass-dock relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-full px-4 py-2"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: navSpotX !== null ? 1 : 0,
              background:
                "radial-gradient(150px circle at var(--nav-spot-x, 50%) 100%, rgba(220,38,38,0.22) 0%, transparent 65%)",
            }}
          />
          <div className="relative z-10 flex items-center gap-3">
            <div className="h-8 w-8 overflow-hidden rounded-full border border-red-500/60">
              <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
            </div>
            <span className="font-display text-sm font-semibold tracking-tight text-[#F5F2ED]">
              Anushka
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-[#8B0D1A]/60 bg-[#8B0D1A]/25 px-2.5 py-0.5 text-[11px] font-medium text-red-200 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
              {stats.guilds} Server{stats.guilds === 1 ? "" : "s"} Live
            </span>
          </div>

          <div className="relative z-10 flex items-center gap-1">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "analytics", label: "Analytics" },
                { id: "modules", label: "Modules" },
                { id: "strikes", label: "Strikes" },
                { id: "commands", label: "Commands" },
                { id: "developer", label: "Dev Console" },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => scrollToSection(t.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[#dc2626] text-[#F5F2ED] shadow-[0_0_18px_rgba(220,38,38,0.45)]"
                      : "text-stone-400 hover:bg-white/[0.05] hover:text-[#F5F2ED]"
                  }`}
                >
                  <TextRoll>{t.label}</TextRoll>
                </button>
              );
            })}

            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex"
            >
              <LightBeamButton type="button" className="px-4 py-1.5 text-xs">
                <TextRoll>Invite</TextRoll>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </LightBeamButton>
            </a>
          </div>
        </nav>
      </header>

      {/* HERO WITH LIGHT LINES, FLIP-FADE KINETIC TEXT & WAVE CANVAS */}
      <section
        id="section-overview"
        className="relative flex min-h-[76vh] flex-col items-center justify-center overflow-hidden px-6 pt-20 pb-16 text-center"
      >
        <LightLines
          className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
          gradientFrom="#dc2626"
          gradientTo="#8B0D1A"
          lightColor="#fca5a5"
          lineColor="#dc2626"
          linesOpacity={0.07}
          lightsOpacity={0.6}
          speedMultiplier={1.15}
        />
        <HeroWaveCanvas />
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#8B0D1A]/35 blur-[85px]" />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 mx-auto max-w-3xl"
        >
          <div className="mx-auto mb-5 h-24 w-24 animate-[pulse-glow_3s_ease-in-out_infinite] overflow-hidden rounded-full border-2 border-red-500/70">
            <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
          </div>

          <div className="mb-4 inline-flex items-center justify-center rounded-full border border-[#8B0D1A]/50 bg-[#120b0c]/85 px-4 py-1.5 backdrop-blur-md">
            <FlipFadeText
              words={["LIVE MUSIC", "ANTINUKE 60S", "AUTOMOD", "ECONOMY", "485 COMMANDS"]}
              interval={2400}
              letterDuration={0.45}
              staggerDelay={0.05}
              exitStaggerDelay={0.03}
              className="min-h-0"
              textClassName="font-mono text-[11px] md:text-xs font-semibold tracking-[0.22em] text-red-300 whitespace-nowrap"
            />
          </div>

          <h1 className="font-display mb-4 text-[clamp(36px,6.2vw,60px)] leading-[0.98] font-semibold tracking-[-0.05em] text-[#F5F2ED]">
            Enhance your server
            <br />
            <span className="font-light italic text-red-400">with Anushka</span>
          </h1>

          <p className="mx-auto mb-8 max-w-lg text-sm text-stone-400 sm:text-base">
            12 operational cogs · 16 categories · Spotify &amp; YouTube voice
            streaming, AES-256-GCM encrypted moderation, and{" "}
            <code className="text-red-300">$</code> prefix commands.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex"
            >
              <LightBeamButton type="button">
                <TextRoll>Invite to Discord</TextRoll>
                <ArrowUpRight className="h-4 w-4" />
              </LightBeamButton>
            </a>

            <LightBeamButton
              type="button"
              gradientColors={["#F5F2ED", "#dc2626", "#F5F2ED"]}
              onClick={() => scrollToSection("commands")}
            >
              <Terminal className="h-4 w-4 text-red-400" />
              <TextRoll>View $ Commands</TextRoll>
            </LightBeamButton>
          </div>
        </motion.div>
      </section>

      <main className="relative z-10 mx-auto max-w-[1060px] px-5 pb-24">
        {/* LIVE DATABASE COUNTER + PERFORMANCE ANALYTICS */}
        <section id="section-analytics" className="mb-16 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="heist-eyebrow px-3 py-1 font-medium">
                {stats.dbConnected ? "MongoDB Live" : "Live Telemetry"}
              </span>
              <h2 className="font-display flex items-center gap-2 text-2xl font-semibold tracking-tight text-[#F5F2ED]">
                <Activity className="h-5 w-5 text-red-400" />
                Live Counter &amp; Performance Analytics
              </h2>
            </div>

            <LightBeamButton
              onClick={() => void fetchStats(true)}
              className="px-4 py-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Syncing…" : "Refresh DB"}
            </LightBeamButton>
          </div>

          {/* Live Counter Tiles */}
          <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                icon: Server,
                num: stats.guilds,
                suffix: "",
                label: "Servers Joined (Live)",
              },
              {
                icon: Gauge,
                num: stats.gatewayPingMs,
                suffix: "ms",
                label: "Gateway Ping",
              },
              {
                icon: AlertTriangle,
                num: stats.totalWarnings,
                suffix: "",
                label: "Warnings Logged",
              },
              {
                icon: Coins,
                num: stats.plansPurchased ?? 0,
                suffix: "",
                label: "Plans Purchased",
              },
            ].map((tile, idx) => {
              const Icon = tile.icon;
              return (
                <motion.div
                  key={tile.label}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.05 }}
                  whileHover={{ y: -3 }}
                  className="h-full"
                >
                  <GlowBorderCard
                    width="100%"
                    aspectRatio="auto"
                    borderRadius="22px"
                    borderWidth="2px"
                    blurAmount="10px"
                    inset="-2px"
                    animationDuration={5 + idx}
                    gradientColors={[
                      "#8B0D1A",
                      "#dc2626",
                      "#ef4444",
                      "#dc2626",
                      "#8B0D1A",
                      "#450a0a",
                      "#b91c1c",
                      "#f87171",
                      "#991b1b",
                      "#8B0D1A",
                    ]}
                    className="h-full !block !bg-[#120b0c]/95 border border-[#8B0D1A]/35 shadow-[0_12px_32px_rgba(0,0,0,0.55)] [&>div:last-child]:block [&>div:last-child]:p-5"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs text-stone-400">
                      <span>{tile.label}</span>
                      <Icon className="h-4 w-4 text-red-400" />
                    </div>
                    <div className="font-display heist-stat-num text-3xl font-semibold tabular-nums">
                      <AnimatedNumber value={tile.num} />
                      {tile.suffix}
                    </div>
                    {tile.label === "Servers Joined (Live)" && (stats.totalMembers ?? 0) > 0 && (
                      <div className="mt-1 text-[11px] text-stone-400 tabular-nums">
                        {(stats.totalMembers ?? 0).toLocaleString()} members tracked
                      </div>
                    )}
                  </GlowBorderCard>
                </motion.div>
              );
            })}
          </div>

          {/* Animated Performance Bars */}
          <div className="heist-card relative overflow-hidden rounded-[24px] p-6">
            <BorderBeam size={240} duration={11} borderWidth={1.5} colorFrom="#dc2626" colorTo="#fca5a5" />
            <div className="mb-4 flex items-center justify-between text-xs text-stone-400">
              <span className="font-medium text-[#F5F2ED]">
                System Performance &amp; Health
              </span>
              <span className="font-mono text-[11px]">
                Updated {new Date(stats.timestamp).toLocaleTimeString()}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {perfMetrics.map((m) => (
                <div key={m.label}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-stone-300">{m.label}</span>
                    <span className="font-mono text-red-300 tabular-nums">{m.value}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${m.pct}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-[#8B0D1A] to-[#ef4444]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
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

          <div className="heist-card relative overflow-hidden rounded-[26px]">
            <BorderBeam size={260} duration={13} delay={3} borderWidth={1.5} colorFrom="#ef4444" colorTo="#8B0D1A" />
            <MorphOrb forceMotion onSubmit={handleAskAnushka} minThinkMs={2200} />
          </div>
        </section>

        {/* MODULES GRID (3D Scroll-Dealt CardDeal Deck) */}
        <section id="section-modules" className="mb-16 scroll-mt-24">
          <div className="relative left-1/2 w-screen -translate-x-1/2">
            <CardDeal
              cards={moduleDealCards}
              columns={3}
              aspect={0.62}
              radius={24}
              length={2.9}
              tint="#dc2626"
              tintInk="#F5F2ED"
              shade="#0B0B0B"
              curl={100}
              headroom={0.23}
              footroom={0.08}
            >
              <div className="absolute inset-0 bg-[#0B0B0B]" />
              <div
                className="pointer-events-none absolute inset-x-[-20%] bottom-0 h-[105svh]"
                style={{
                  opacity: "calc(0.08 + var(--form) * 0.92)",
                  translate: "0 calc((1 - var(--form)) * 18svh)",
                }}
              >
                <div className="absolute inset-0 bg-[radial-gradient(55%_62%_at_50%_100%,rgba(254,202,202,0.55)_0%,rgba(220,38,38,0.5)_22%,rgba(139,13,26,0.68)_46%,rgba(55,6,12,0.85)_72%,transparent_96%)]" />
              </div>

              <div className="pointer-events-none relative z-10 mx-auto max-w-[1000px] px-6 pt-24">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="heist-eyebrow px-3 py-1 font-medium">Architecture</span>
                    <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED]">
                      Everything your server needs
                    </h2>
                  </div>
                  <span className="text-xs text-stone-400">
                    Scroll to deal modules · Move cursor to light grid
                  </span>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-[4svh] text-center">
                <div
                  style={{
                    opacity: "clamp(0, 1 - (var(--p) - 0.01) * 11, 1)",
                    translate: "0 calc(clamp(0, var(--p) - 0.01, 0.1) * -60svh)",
                    filter: "blur(calc(clamp(0, var(--p) - 0.01, 0.1) * 60px))",
                  }}
                >
                  <p className="font-display text-[clamp(2rem,5vw,3.75rem)] leading-[1.04] font-semibold tracking-tight text-[#F5F2ED]">
                    Nine Core Modules.
                    <span className="mt-1 block text-red-400/80">Scroll to Deal Them.</span>
                  </p>
                </div>
              </div>
            </CardDeal>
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

          <div className="heist-card relative overflow-hidden rounded-[24px] p-4 sm:p-6">
            <BorderBeam size={220} duration={12} delay={5} borderWidth={1.5} colorFrom="#dc2626" colorTo="#fca5a5" />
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

        {/* 16-CATEGORY $ COMMANDS BROWSER (CardDeal Spotlight + Interactive Animated Grid) */}
        <section id="section-commands" className="mb-16 scroll-mt-24">
          <div className="relative left-1/2 mb-10 w-screen -translate-x-1/2">
            <CardDeal
              key={cmdCat}
              cards={commandDealCards}
              columns={3}
              aspect={0.62}
              radius={22}
              length={2.3}
              tint="#dc2626"
              tintInk="#F5F2ED"
              shade="#0B0B0B"
              curl={95}
              headroom={0.24}
              footroom={0.08}
            >
              <div className="absolute inset-0 bg-[#0B0B0B]" />
              <div
                className="pointer-events-none absolute inset-x-[-20%] bottom-0 h-[105svh]"
                style={{
                  opacity: "calc(0.08 + var(--form) * 0.92)",
                  translate: "0 calc((1 - var(--form)) * 18svh)",
                }}
              >
                <div className="absolute inset-0 bg-[radial-gradient(55%_62%_at_50%_100%,rgba(254,202,202,0.5)_0%,rgba(220,38,38,0.45)_24%,rgba(139,13,26,0.65)_48%,rgba(55,6,12,0.85)_74%,transparent_96%)]" />
              </div>

              <div className="pointer-events-none relative z-10 mx-auto max-w-[1000px] px-6 pt-24">
                <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                  485 Commands · 16 Categories · $ Prefix
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-[#F5F2ED]">
                    Commands
                  </h2>
                  <span className="text-xs text-stone-400">
                    Scroll to deal flagship commands · Filter all 485 below
                  </span>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-[4svh] text-center">
                <div
                  style={{
                    opacity: "clamp(0, 1 - (var(--p) - 0.01) * 11, 1)",
                    translate: "0 calc(clamp(0, var(--p) - 0.01, 0.1) * -60svh)",
                    filter: "blur(calc(clamp(0, var(--p) - 0.01, 0.1) * 60px))",
                  }}
                >
                  <p className="font-display text-[clamp(2rem,5vw,3.5rem)] leading-[1.04] font-semibold tracking-tight text-[#F5F2ED]">
                    485 Commands, Ready.
                    <span className="mt-1 block text-red-400/80">Scroll to Deal Deck.</span>
                  </p>
                </div>
              </div>
            </CardDeal>
          </div>

          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                Live Command Explorer · Click Any Card to Copy
              </span>
              <h3 className="font-display text-xl font-semibold tracking-tight text-[#F5F2ED]">
                All {CATEGORIES.find((c) => c.id === cmdCat)?.label ?? "Commands"}
              </h3>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search $ commands across 16 categories…"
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

          {/* 3-Column 3D-Curl Animated Command Cards with LightBeam Copy Buttons */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 [perspective:1100px]">
            {filteredCommands.map((item, idx) => {
              const isCopied = copiedCmd === item.cmd;
              const fromLeft = idx % 3 === 0;
              return (
                <motion.div
                  key={item.cmd}
                  layout
                  initial={{
                    opacity: 0,
                    y: 44,
                    rotateX: 18,
                    rotateY: fromLeft ? -22 : 22,
                    rotateZ: fromLeft ? -6 : 6,
                    scale: 0.94,
                  }}
                  whileInView={{
                    opacity: 1,
                    y: 0,
                    rotateX: 0,
                    rotateY: 0,
                    rotateZ: 0,
                    scale: 1,
                  }}
                  viewport={{ once: true, amount: 0.12 }}
                  whileHover={{ y: -4, rotateX: 2 }}
                  transition={{
                    duration: 0.45,
                    delay: (idx % 6) * 0.04,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="heist-card flex flex-col justify-between rounded-[22px] p-5 [transform-style:preserve-3d]"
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

                    <LightBeamButton
                      type="button"
                      onClick={() => copyCommand(item.cmd)}
                      className="px-3 py-1 text-[11px]"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </LightBeamButton>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* PREMIUM CHECKOUT, RESILIENCE TESTS & OWNER DEVELOPER DASHBOARD */}
        <section id="section-developer" className="mb-16 scroll-mt-24">
          {paymentAlert && (
            <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-red-500/50 bg-[#8B0D1A]/30 px-5 py-3.5 text-xs text-red-200">
              <span>⚠️ {paymentAlert}</span>
              <button
                type="button"
                onClick={() => {
                  setPaymentAlert(null);
                  window.history.replaceState({}, "", "/");
                }}
                className="rounded-lg border border-red-400/30 px-2.5 py-1 text-[11px] hover:bg-red-500/20"
              >
                Dismiss
              </button>
            </div>
          )}
          <DeveloperConsole
            view="checkout"
            onPaymentRedirect={(msg) => setPaymentAlert(msg)}
            onToast={showToast}
          />
        </section>

        {/* SKIPER UI SCROLL-CONVERGING KINETIC TYPOGRAPHY BAND */}
        <section aria-label="Brand showcase" className="mb-12">
          <ScrollConvergeText
            text="ANUSHKA DISCORD BOT"
            className="font-display text-2xl font-bold tracking-[0.18em] text-[#F5F2ED]/85 sm:text-4xl"
          />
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

      {/* RIGHT-SIDE FLOATING TASKBAR */}
      <aside
        aria-label="Side taskbar"
        className="glass-dock fixed top-1/2 right-3 z-40 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-2xl p-2 md:flex"
      >
        {(
          [
            { id: "overview", icon: Sparkles, label: "Overview" },
            { id: "analytics", icon: Activity, label: "Analytics" },
            { id: "modules", icon: Shield, label: "Modules" },
            { id: "commands", icon: Terminal, label: "Commands" },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              onClick={() => scrollToSection(item.id)}
              className={`grid h-9 w-9 place-items-center rounded-xl transition ${
                active
                  ? "bg-[#dc2626] text-white shadow-[0_0_16px_rgba(220,38,38,0.45)]"
                  : "text-stone-400 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        <div className="my-0.5 h-px w-5 bg-white/10" />

        <button
          type="button"
          title="Open Owner Developer Dashboard"
          onClick={() => setDevDrawerOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-xl border border-red-500/40 bg-[#8B0D1A]/30 text-red-300 shadow-[0_0_18px_rgba(220,38,38,0.35)] transition hover:bg-[#dc2626] hover:text-white"
        >
          <Lock className="h-4 w-4" />
        </button>

        {/* Right-Hand Side Vertical Scroll Slider */}
        <div className="mt-1 flex flex-col items-center gap-1 border-t border-white/10 pt-2">
          <input
            type="range"
            min={0}
            max={100}
            value={scrollPct}
            aria-label="Scroll page"
            onChange={(e) => {
              const pct = Number(e.target.value);
              const doc = document.documentElement;
              const max = Math.max(0, doc.scrollHeight - doc.clientHeight);
              window.scrollTo({ top: (pct / 100) * max, behavior: "auto" });
              setScrollPct(pct);
            }}
            className="h-24 w-2 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#dc2626]"
            style={{ writingMode: "vertical-lr" }}
          />
          <span className="font-mono text-[9px] text-stone-400">{scrollPct}%</span>
        </div>
      </aside>

      {/* SLIDE-OVER OWNER DEVELOPER DASHBOARD DRAWER */}
      <AnimatePresence>
        {devDrawerOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDevDrawerOpen(false)}
              className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
            />
            <motion.div
              ref={drawerRef}
              onScroll={() => {
                const el = drawerRef.current;
                if (!el) return;
                const max = Math.max(1, el.scrollHeight - el.clientHeight);
                setDrawerScrollPct(Math.round((el.scrollTop / max) * 100));
              }}
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-y-0 right-0 z-50 w-full max-w-6xl overflow-y-auto border-l border-red-500/30 bg-[#0B0B0B]/95 p-4 pr-10 shadow-2xl backdrop-blur-xl sm:p-6 sm:pr-12"
            >
              {/* Drawer Right-Side Vertical Slider */}
              <div className="fixed top-1/2 right-2 z-50 flex -translate-y-1/2 flex-col items-center gap-1 rounded-full border border-white/15 bg-black/70 px-1.5 py-2.5 backdrop-blur-md">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={drawerScrollPct}
                  aria-label="Scroll dashboard"
                  onChange={(e) => {
                    const pct = Number(e.target.value);
                    const el = drawerRef.current;
                    if (!el) return;
                    const max = Math.max(0, el.scrollHeight - el.clientHeight);
                    el.scrollTop = (pct / 100) * max;
                    setDrawerScrollPct(pct);
                  }}
                  className="h-28 w-2 cursor-pointer appearance-none rounded-full bg-white/20 accent-[#11834d]"
                  style={{ writingMode: "vertical-lr" }}
                />
                <span className="font-mono text-[9px] text-stone-300">{drawerScrollPct}%</span>
              </div>
              <div className="mb-5 flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2.5">
                  <Lock className="h-4 w-4 text-red-400" />
                  <span className="font-anton text-xl tracking-wide text-[#F5F2ED] uppercase">
                    Side Taskbar · Owner Dashboard
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDevDrawerOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-white/5 text-stone-300 hover:border-red-500/50 hover:text-white"
                  aria-label="Close Developer Dashboard"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <DeveloperConsole
                view="dashboard"
                onPaymentRedirect={(msg) => setPaymentAlert(msg)}
                onToast={showToast}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {toast && (
        <div className="glass-dock fixed bottom-6 left-1/2 z-50 flex animate-[toast-pop_0.2s_ease-out_both] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-[#F5F2ED]">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
