import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Lenis from "lenis";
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
  ChevronRight,
  Zap,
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

function SpotlightMotionCard({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 26, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: false, amount: 0.08 }}
      whileHover={{ y: -4, scale: 1.012 }}
      transition={{ duration: 0.36, delay, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={(e) => {
        const el = cardRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
        el.style.setProperty("--my", `${e.clientY - rect.top}px`);
      }}
      className={`group heist-card relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgba(220, 38, 38, 0.16), transparent 72%)",
        }}
      />
      {children}
    </motion.div>
  );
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
    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => 1 - Math.pow(1 - t, 4),
      smoothWheel: true,
    });
    let raf = 0;
    const rafLoop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(rafLoop);
    };
    raf = requestAnimationFrame(rafLoop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);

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
    { id: "01", tag: "VOICE", stack: "Davey E2EE", icon: Disc3, title: "Spotify + YouTube Music", desc: "Resolves Spotify links via oEmbed and streams via yt-dlp + FFmpeg + Davey E2EE." },
    { id: "02", tag: "MOD", stack: "Role Sync", icon: Shield, title: "Moderation", desc: "Kick, ban, unban, native timeouts, purge, and MongoDB role bindings." },
    { id: "03", tag: "SHIELD", stack: "AES-256", icon: AlertTriangle, title: "AutoMod & Strikes", desc: "5-tier automatic escalation with AES-256-GCM encrypted reason logs." },
    { id: "04", tag: "DEFENSE", stack: "60s Guard", icon: Siren, title: "AntiNuke Shield", desc: "Rolling 60s protection against mass bans, kicks, deletions, and webhooks." },
    { id: "05", tag: "ECO", stack: "Vault + Casino", icon: Coins, title: "Economy & Casino", desc: "Wallet/bank vault, daily, work, rob, leaderboard, slots, dice, and blackjack." },
    { id: "06", tag: "ARCADE", stack: "Live Buttons", icon: Gamepad2, title: "Fun & Mini-Games", desc: "Interactive button RPS, 8-ball, snake, cookie, tictactoe, and safe math." },
    { id: "07", tag: "SOCIAL", stack: "Family Trees", icon: Heart, title: "Social & Family", desc: "Roleplay actions plus persistent marriage & adoption trees in MongoDB." },
    { id: "08", tag: "TOOLS", stack: "Server Themes", icon: Wrench, title: "Utility & Customize", desc: "Base64, hex color inspector, custom tags, settings, and server themes." },
    { id: "09", tag: "EVENTS", stack: "Auto Join", icon: Gift, title: "Giveaways & Joins", desc: "Button-entry timed giveaways, rerolls, and auto ping-on-join channels." },
  ];

  const moduleDealCards: DealCard[] = MODULE_DEFS.map((mod) => {
    const Icon = mod.icon;
    return {
      label: `${mod.title}: ${mod.desc}`,
      content: (
        <div className="group h-full w-full overflow-hidden rounded-[22px] border border-[#8B0D1A]/45 bg-[linear-gradient(155deg,#180b0e_0%,#0B0B0B_75%)] text-[var(--deal-ink,#F5F2ED)] shadow-[0_14px_34px_rgba(0,0,0,0.6)] transition-transform duration-300 hover:-translate-y-1 [container-type:size]">
          <div className="flex h-full flex-col justify-between p-[6.5cqw]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-[2.5cqw]">
                <span className="font-mono text-[4.6cqw] font-bold tracking-wider text-red-400/90">
                  {mod.id}
                </span>
                <span className="rounded-full border border-red-500/35 bg-[#8B0D1A]/25 px-[2.4cqw] py-[0.6cqw] font-mono text-[2.7cqw] font-semibold tracking-widest text-red-200 uppercase">
                  {mod.tag}
                </span>
              </div>
              <div className="inline-flex rounded-[11px] border border-white/15 bg-white/[0.06] p-[2.3cqw] text-[var(--deal-ink,#fca5a5)]">
                <Icon className="h-[5.4cqw] w-[5.4cqw]" />
              </div>
            </div>

            <div className="my-[1cqw] border-l-2 border-red-500/60 pl-[3.5cqw]">
              <h3 className="font-display mb-[1.4cqw] text-[5.4cqw] leading-tight font-semibold tracking-tight">
                {mod.title}
              </h3>
              <p className="line-clamp-2 text-[3.6cqw] leading-[1.35] text-[var(--deal-mute,#a8a29e)]">
                {mod.desc}
              </p>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-[2.2cqw] text-[2.9cqw] text-stone-400">
              <span className="inline-flex items-center gap-[1.5cqw] font-mono">
                <span className="h-[1.6cqw] w-[1.6cqw] rounded-full bg-red-500 shadow-[0_0_8px_#dc2626]" />
                {mod.stack}
              </span>
              <span className="font-mono text-red-300/90 uppercase">Ready →</span>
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
        <div className="h-full w-full overflow-hidden rounded-[22px] border border-[#8B0D1A]/45 bg-[linear-gradient(155deg,#170a0d_0%,#0B0B0B_78%)] text-[var(--deal-ink,#F5F2ED)] [container-type:size]">
          <div className="flex h-full flex-col justify-between p-[6cqw]">
            <div className="flex items-center justify-between border-b border-white/10 pb-[2.2cqw]">
              <div className="flex items-center gap-[1.6cqw]">
                <span className="h-[1.8cqw] w-[1.8cqw] rounded-full bg-red-500" />
                <span className="h-[1.8cqw] w-[1.8cqw] rounded-full bg-amber-400/70" />
                <span className="ml-[1cqw] font-mono text-[4.8cqw] font-semibold tracking-tight text-[#F5F2ED]">
                  {item.cmd}
                </span>
              </div>
              <span className="rounded-full border border-white/20 bg-white/[0.06] px-[2.4cqw] py-[0.6cqw] font-mono text-[2.7cqw] font-semibold tracking-wider uppercase">
                {item.tier || item.cat}
              </span>
            </div>

            <p className="line-clamp-2 text-[3.7cqw] leading-[1.38] text-[var(--deal-mute,#a8a29e)]">
              {item.desc}
            </p>

            <div className="flex items-center justify-between gap-2 pt-[1.5cqw]">
              <div className="flex flex-wrap gap-[1.4cqw]">
                {item.args.length > 0 ? (
                  item.args.slice(0, 2).map((arg) => (
                    <span
                      key={arg}
                      className="rounded-md border border-red-500/25 bg-[#8B0D1A]/15 px-[2cqw] py-[0.6cqw] font-mono text-[2.9cqw] text-red-200"
                    >
                      &lt;{arg}&gt;
                    </span>
                  ))
                ) : (
                  <span className="font-mono text-[2.9cqw] text-[var(--deal-mute,#78716c)]">no args</span>
                )}
              </div>
              <LightBeamButton
                type="button"
                onClick={() => copyCommand(item.cmd)}
                className="px-[3cqw] py-[1.1cqw] text-[3.2cqw]"
              >
                {isCopied ? (
                  <>
                    <Check className="h-[3.4cqw] w-[3.4cqw] text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-[3.4cqw] w-[3.4cqw]" />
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
      {/* FLOATING BLACK & CRIMSON GLASS NAV PILL (Single-Row Spotlight + TextRoll) */}
      <header className="sticky top-4 z-50 mx-auto max-w-[1120px] px-4 md:pr-24">
        <nav
          ref={navContainerRef}
          aria-label="Primary navigation"
          onMouseMove={(e) => {
            const rect = navContainerRef.current?.getBoundingClientRect();
            if (rect) setNavSpotX(e.clientX - rect.left);
          }}
          onMouseLeave={() => setNavSpotX(null)}
          style={{ "--nav-spot-x": `${navSpotX ?? 0}px` } as React.CSSProperties}
          className="glass-dock relative flex flex-nowrap items-center justify-between gap-2 overflow-hidden rounded-full px-3.5 py-2 whitespace-nowrap"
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
          <div className="relative z-10 flex shrink-0 items-center gap-2.5">
            <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-red-500/60">
              <img src="/avatar.jpg" alt="Anushka" className="h-full w-full object-cover" />
            </div>
            <span className="font-display text-sm font-semibold tracking-tight text-[#F5F2ED]">
              Anushka
            </span>
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[#8B0D1A]/60 bg-[#8B0D1A]/25 px-2.5 py-0.5 text-[11px] font-medium text-red-200 lg:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
              {stats.guilds} Server{stats.guilds === 1 ? "" : "s"} Live
            </span>
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-0.5 sm:gap-1">
            {(
              [
                { id: "overview", label: "Overview" },
                { id: "analytics", label: "Analytics" },
                { id: "modules", label: "Modules" },
                { id: "strikes", label: "Strikes" },
                { id: "commands", label: "Commands" },
                { id: "developer", label: "Console" },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => scrollToSection(t.id)}
                  className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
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
              className="ml-1 inline-flex shrink-0"
            >
              <LightBeamButton type="button" className="px-3.5 py-1.5 text-xs">
                <TextRoll>Invite</TextRoll>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              </LightBeamButton>
            </a>
          </div>
        </nav>
      </header>

      {/* HERO WITH LIGHT LINES, FLIP-FADE KINETIC TEXT & WAVE CANVAS */}
      <section
        id="section-overview"
        className="relative flex min-h-[78vh] flex-col items-center justify-center overflow-hidden px-6 pt-24 pb-16 text-center md:pr-20"
      >
        <LightLines
          className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
          gradientFrom="#dc2626"
          gradientTo="#8B0D1A"
          lightColor="#fca5a5"
          lineColor="#dc2626"
          linesOpacity={0.08}
          lightsOpacity={0.65}
          speedMultiplier={1.2}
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

          <div className="mb-5 inline-flex h-8 min-w-[180px] items-center justify-center rounded-full border border-[#8B0D1A]/55 bg-[#120b0c]/90 px-4 backdrop-blur-md">
            <FlipFadeText
              words={["LIVE MUSIC", "ANTINUKE 60S", "AUTOMOD", "ECONOMY", "485 COMMANDS"]}
              interval={2200}
              letterDuration={0.42}
              staggerDelay={0.045}
              exitStaggerDelay={0.025}
              className="min-h-0"
              textClassName="font-mono text-[11px] md:text-xs font-semibold tracking-[0.22em] text-red-300 whitespace-nowrap"
            />
          </div>

          <h1 className="font-display mb-4 text-[clamp(36px,6.2vw,64px)] leading-[0.96] font-semibold tracking-[-0.045em] text-[#F5F2ED]">
            Command your server
            <br />
            <span className="bg-gradient-to-r from-red-300 via-red-400 to-[#dc2626] bg-clip-text font-light italic text-transparent">
              with Anushka
            </span>
          </h1>

          <div className="mx-auto mb-8 flex flex-wrap items-center justify-center gap-2 text-xs text-stone-300">
            {["12 Active Cogs", "16 Categories", "Spotify + YouTube E2EE", "AES-256 Strikes", "$ Prefix"].map((spec) => (
              <span
                key={spec}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-stone-300"
              >
                {spec}
              </span>
            ))}
          </div>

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
              <TextRoll>Explore 485 Commands</TextRoll>
            </LightBeamButton>
          </div>
        </motion.div>
      </section>

      <main className="relative z-10 w-full pb-24">
        <div className="mx-auto max-w-[1120px] px-5 md:pr-24">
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

          {/* Live Counter Tiles (Equal-Height Glowing Bento KPI Cards) */}
          <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                icon: Server,
                tag: "GUILDS",
                num: stats.guilds,
                suffix: "",
                label: "Servers Joined",
                sub: `${(stats.totalMembers ?? 0).toLocaleString()} members live`,
                bar: 92,
              },
              {
                icon: Gauge,
                tag: "WS PING",
                num: stats.gatewayPingMs,
                suffix: "ms",
                label: "Gateway Latency",
                sub: "Discord WebSocket shard",
                bar: Math.max(40, Math.min(98, 100 - stats.gatewayPingMs * 0.25)),
              },
              {
                icon: AlertTriangle,
                tag: "SAFETY",
                num: stats.totalWarnings,
                suffix: "",
                label: "Warnings Logged",
                sub: "AES-256-GCM audit trail",
                bar: 68,
              },
              {
                icon: Coins,
                tag: "BILLING",
                num: stats.plansPurchased ?? 0,
                suffix: "",
                label: "Plans Purchased",
                sub: "Live checkout upgrades",
                bar: 54,
              },
            ].map((tile, idx) => {
              const Icon = tile.icon;
              return (
                <motion.div
                  key={tile.label}
                  initial={{ opacity: 0, y: 20, scale: 0.96 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: false, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: idx * 0.06 }}
                  whileHover={{ y: -4, scale: 1.015 }}
                  className="h-full"
                >
                  <GlowBorderCard
                    width="100%"
                    height="100%"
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
                    className="h-full !block !bg-[#11090b]/95 border border-[#8B0D1A]/35 shadow-[0_12px_32px_rgba(0,0,0,0.55)] [&>div:last-child]:flex [&>div:last-child]:h-full [&>div:last-child]:flex-col [&>div:last-child]:justify-between [&>div:last-child]:p-5"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-[#8B0D1A]/20 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-red-200">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                        {tile.tag}
                      </span>
                      <div className="grid h-7 w-7 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-red-400">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-medium text-stone-400">{tile.label}</div>
                      <div className="font-display heist-stat-num mt-0.5 text-3xl font-semibold tabular-nums">
                        <AnimatedNumber value={tile.num} />
                        {tile.suffix}
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1.5 text-[11px] text-stone-400 tabular-nums">
                        {tile.sub}
                      </div>
                      <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                        <motion.div
                          initial={{ width: 0 }}
                          whileInView={{ width: `${tile.bar}%` }}
                          viewport={{ once: false }}
                          transition={{ duration: 0.75, delay: idx * 0.08 }}
                          className="h-full rounded-full bg-gradient-to-r from-[#8B0D1A] via-[#dc2626] to-[#fca5a5]"
                        />
                      </div>
                    </div>
                  </GlowBorderCard>
                </motion.div>
              );
            })}
          </div>

          {/* Animated System Performance Telemetry Grid */}
          <div className="heist-card relative overflow-hidden rounded-[24px] p-5 sm:p-6">
            <BorderBeam size={240} duration={11} borderWidth={1.5} colorFrom="#dc2626" colorTo="#fca5a5" />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-red-400" />
                <span className="text-xs font-semibold tracking-wide text-[#F5F2ED] uppercase">
                  System Performance &amp; Health
                </span>
              </div>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-stone-400">
                Synced {new Date(stats.timestamp).toLocaleTimeString()}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {perfMetrics.map((m, i) => (
                <div
                  key={m.label}
                  className="rounded-2xl border border-white/[0.07] bg-black/35 p-3.5 transition-colors hover:border-red-500/35"
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-stone-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      {m.label}
                    </span>
                    <span className="font-mono font-semibold text-red-300 tabular-nums">{m.value}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <motion.div
                      initial={{ width: 0 }}
                      whileInView={{ width: `${m.pct}%` }}
                      viewport={{ once: false }}
                      transition={{ duration: 0.85, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-[#8B0D1A] via-[#dc2626] to-[#ef4444]"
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
        </div>

        {/* MODULES GRID (3D Scroll-Dealt Bento Architecture Deck) */}
        <section id="section-modules" className="mb-16 w-full scroll-mt-24">
          <div className="w-full">
            <CardDeal
              cards={moduleDealCards}
              columns={3}
              aspect={0.62}
              radius={22}
              length={1.95}
              tint="#dc2626"
              tintInk="#F5F2ED"
              shade="#0B0B0B"
              curl={100}
              headroom={0.28}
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

              <div className="pointer-events-none relative z-10 mx-auto max-w-[1120px] px-5 pt-28 sm:pt-32 md:pr-24">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                      Architecture · 01 — 09
                    </span>
                    <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED] sm:text-3xl">
                      Everything your server needs
                    </h2>
                  </div>
                  <span className="rounded-full border border-white/10 bg-black/50 px-3 py-1 font-mono text-[11px] text-stone-300 backdrop-blur-md">
                    Scroll to deal deck · Cursor illuminates grid
                  </span>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-[4svh] text-center md:pr-24">
                <div
                  style={{
                    opacity: "clamp(0, 1 - (var(--p) - 0.01) * 11, 1)",
                    translate: "0 calc(clamp(0, var(--p) - 0.01, 0.1) * -60svh)",
                    filter: "blur(calc(clamp(0, var(--p) - 0.01, 0.1) * 60px))",
                  }}
                >
                  <p className="font-display text-[clamp(2rem,5vw,3.75rem)] leading-[1.04] font-semibold tracking-tight text-[#F5F2ED]">
                    Nine Core Modules.
                    <span className="mt-1 block text-red-400/85">Keep Scrolling to Deal.</span>
                  </p>
                </div>
              </div>
            </CardDeal>
          </div>
        </section>

        {/* STRIKE ESCALATION LADDER (Interactive Split-Pane Animated Stepper) */}
        <section id="section-strikes" className="mx-auto mb-16 max-w-[1120px] scroll-mt-24 px-5 md:pr-24">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                AutoMod Protocol · 5-Tier Matrix
              </span>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED] sm:text-3xl">
                Strike Escalation Ladder
              </h2>
            </div>
            <span className="font-mono text-xs text-stone-400">Select a strike tier →</span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="heist-card relative overflow-hidden rounded-[24px] p-3 lg:col-span-7">
              <BorderBeam size={200} duration={12} delay={5} borderWidth={1.5} colorFrom="#dc2626" colorTo="#fca5a5" />
              <div className="flex flex-col gap-1.5">
                {STRIKE_LADDER.map((tier) => {
                  const active = selectedStrike === tier.tier;
                  return (
                    <button
                      key={tier.badge}
                      type="button"
                      onClick={() => setSelectedStrike(tier.tier)}
                      className={`relative flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition ${
                        active ? "text-[#F5F2ED]" : "text-stone-300 hover:bg-white/[0.04]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="strike-active-bg"
                          transition={{ type: "spring", stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-2xl border border-red-500/45 bg-[#8B0D1A]/25"
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-3.5">
                        <span
                          className={`min-w-[82px] rounded-full border px-2.5 py-1 text-center font-mono text-[11px] font-semibold tabular-nums ${tier.badgeClass}`}
                        >
                          {tier.badge}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{tier.title}</div>
                          <div className="text-xs text-stone-400">{tier.desc}</div>
                        </div>
                      </div>
                      <ChevronRight
                        className={`relative z-10 h-4 w-4 transition-transform ${
                          active ? "translate-x-0.5 text-red-400" : "text-stone-600"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="heist-card relative flex flex-col justify-between overflow-hidden rounded-[24px] p-6 lg:col-span-5">
              <BorderBeam size={180} duration={10} delay={2} borderWidth={1.5} colorFrom="#ef4444" colorTo="#8B0D1A" />
              <AnimatePresence mode="wait">
                {(() => {
                  const current =
                    STRIKE_LADDER.find((s) => s.tier === selectedStrike) ?? STRIKE_LADDER[0];
                  return (
                    <motion.div
                      key={current.tier}
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -12, scale: 0.98 }}
                      transition={{ duration: 0.25 }}
                      className="flex h-full flex-col justify-between gap-5"
                    >
                      <div>
                        <div className="mb-3 flex items-center justify-between">
                          <span
                            className={`rounded-full border px-3 py-1 font-mono text-xs font-semibold ${current.badgeClass}`}
                          >
                            {current.badge} / Tier {current.tier}
                          </span>
                          <span className="font-mono text-[11px] text-red-300">
                            Severity {current.tier * 20}%
                          </span>
                        </div>
                        <h3 className="font-display mb-2 text-2xl font-semibold text-[#F5F2ED]">
                          {current.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-stone-300">{current.detail}</p>
                      </div>

                      <div className="space-y-3 border-t border-white/10 pt-4">
                        <div className="flex items-center justify-between text-[11px] text-stone-400">
                          <span>Escalation Pressure</span>
                          <span className="font-mono text-red-300">Stage {current.tier} of 5</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${current.tier * 20}%` }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                            className="h-full rounded-full bg-gradient-to-r from-[#8B0D1A] via-[#dc2626] to-[#fca5a5]"
                          />
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 font-mono text-[11px] text-stone-400">
                          $warn @user &quot;{current.title.toLowerCase()}&quot; · Encrypted audit
                        </div>
                      </div>
                    </motion.div>
                  );
                })()}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* 16-CATEGORY $ COMMANDS BROWSER (Terminal Flagship Deck + Interactive Spotlight Explorer) */}
        <section id="section-commands" className="mb-16 w-full scroll-mt-24">
          <div className="mb-10 w-full">
            <CardDeal
              key={cmdCat}
              cards={commandDealCards}
              columns={3}
              aspect={0.62}
              radius={22}
              length={1.75}
              tint="#dc2626"
              tintInk="#F5F2ED"
              shade="#0B0B0B"
              curl={95}
              headroom={0.28}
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

              <div className="pointer-events-none relative z-10 mx-auto max-w-[1120px] px-5 pt-28 sm:pt-32 md:pr-24">
                <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                  485 Commands · 16 Categories · $ Prefix
                </span>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED] sm:text-3xl">
                    Flagship Command Deck
                  </h2>
                  <span className="rounded-full border border-white/10 bg-black/50 px-3 py-1 font-mono text-[11px] text-stone-300 backdrop-blur-md">
                    Dealt deck ({cmdCat.toUpperCase()}) · Full explorer below
                  </span>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-[4svh] text-center md:pr-24">
                <div
                  style={{
                    opacity: "clamp(0, 1 - (var(--p) - 0.01) * 11, 1)",
                    translate: "0 calc(clamp(0, var(--p) - 0.01, 0.1) * -60svh)",
                    filter: "blur(calc(clamp(0, var(--p) - 0.01, 0.1) * 60px))",
                  }}
                >
                  <p className="font-display text-[clamp(2rem,5vw,3.5rem)] leading-[1.04] font-semibold tracking-tight text-[#F5F2ED]">
                    485 Commands, Ready.
                    <span className="mt-1 block text-red-400/85">Keep Scrolling to Deal.</span>
                  </p>
                </div>
              </div>
            </CardDeal>
          </div>

          <div className="mx-auto max-w-[1120px] px-5 md:pr-24">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                Command Matrix · {filteredCommands.length} Shown
              </span>
              <h3 className="font-display text-2xl font-semibold tracking-tight text-[#F5F2ED]">
                All {CATEGORIES.find((c) => c.id === cmdCat)?.label ?? "Commands"} Commands
              </h3>
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search $ commands across 16 categories…"
                className="w-full rounded-[14px] border border-[#8B0D1A]/45 bg-[#120c0d]/85 py-2.5 pr-9 pl-10 text-xs text-[#F5F2ED] placeholder:text-stone-500 focus:border-red-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-stone-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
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

          {/* Redesigned Terminal Spotlight Bento Cards with Live Animations */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCommands.map((item, idx) => {
              const isCopied = copiedCmd === item.cmd;
              return (
                <SpotlightMotionCard
                  key={`${cmdCat}-${item.cmd}`}
                  delay={(idx % 6) * 0.04}
                  className="flex flex-col justify-between rounded-[22px] p-0"
                >
                  {/* Top terminal bar */}
                  <div className="flex items-center justify-between border-b border-white/[0.08] bg-black/45 px-4 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-red-500 shadow-[0_0_8px_#dc2626]" />
                      <span className="truncate font-mono text-[13px] font-semibold text-[#F5F2ED]">
                        {item.cmd}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider uppercase ${tierBadgeClass(
                        item.tier
                      )}`}
                    >
                      {item.tier || item.cat}
                    </span>
                  </div>

                  {/* Body with crimson accent line */}
                  <div className="flex-1 px-4 py-3.5">
                    <p className="border-l-2 border-[#8B0D1A]/75 pl-3 text-xs leading-relaxed text-stone-300">
                      {item.desc}
                    </p>
                  </div>

                  {/* Bottom argument syntax & copy strip */}
                  <div className="flex items-center justify-between gap-2 border-t border-dashed border-white/[0.08] bg-black/25 px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {item.args.length > 0 ? (
                        item.args.map((arg) => (
                          <span
                            key={arg}
                            className="rounded-md border border-red-500/25 bg-[#8B0D1A]/15 px-2 py-0.5 font-mono text-[10px] text-red-200"
                          >
                            &lt;{arg}&gt;
                          </span>
                        ))
                      ) : (
                        <span className="font-mono text-[10px] text-stone-500">no args</span>
                      )}
                    </div>

                    <LightBeamButton
                      type="button"
                      onClick={() => copyCommand(item.cmd)}
                      className="shrink-0 px-3 py-1 text-[11px]"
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
                </SpotlightMotionCard>
              );
            })}
          </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1120px] px-5 md:pr-24">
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
        </div>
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
