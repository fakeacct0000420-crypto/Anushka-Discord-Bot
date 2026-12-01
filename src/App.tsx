import { useEffect, useState } from "react";
import {
  Shield,
  AlertTriangle,
  Siren,
  Music,
  Star,
  Plus,
  Sparkles,
  Check,
  Copy,
  Terminal,
  Activity,
  Lock,
  ArrowUpRight,
} from "lucide-react";
import MorphOrb from "@/components/ui/ai-thiking-orb-and-input";

interface BotStats {
  guilds?: number;
  totalWarnings?: number;
  totalStrikes?: number;
  antinukeEvents?: number;
}

type NavTab = "overview" | "modules" | "strikes" | "commands";
type CmdCategory = "all" | "moderation" | "automod" | "music" | "setup";

const INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1558027236291121163&permissions=8&scope=bot%20applications.commands";
const GITHUB_URL =
  "https://github.com/fakeacct0000420-crypto/Anushka-Discord-Bot";

const COMMANDS: { cmd: string; cat: Exclude<CmdCategory, "all">; desc: string }[] = [
  { cmd: "!kick", cat: "moderation", desc: "Remove a member from the server" },
  { cmd: "!ban", cat: "moderation", desc: "Permanently ban a member" },
  { cmd: "!unban", cat: "moderation", desc: "Revoke an existing user ban" },
  { cmd: "!timeout", cat: "moderation", desc: "Apply a native Discord timeout" },
  { cmd: "!untimeout", cat: "moderation", desc: "Clear an active timeout early" },
  { cmd: "!purge", cat: "moderation", desc: "Bulk-delete recent channel messages" },
  { cmd: "!warn", cat: "automod", desc: "Issue strike & trigger escalation" },
  { cmd: "!strikes", cat: "automod", desc: "Inspect encrypted strike history" },
  { cmd: "!clearstrikes", cat: "automod", desc: "Reset a member's strike record" },
  { cmd: "!play", cat: "music", desc: "Stream audio via yt-dlp in VC" },
  { cmd: "!skip", cat: "music", desc: "Advance to the next queued track" },
  { cmd: "!pause", cat: "music", desc: "Pause current voice playback" },
  { cmd: "!resume", cat: "music", desc: "Resume paused track" },
  { cmd: "!stop", cat: "music", desc: "Stop playback and clear queue" },
  { cmd: "!queue", cat: "music", desc: "Display upcoming guild tracks" },
  { cmd: "!loop", cat: "music", desc: "Toggle single-track loop mode" },
  { cmd: "!volume", cat: "music", desc: "Adjust voice stream volume" },
  { cmd: "!setmodrole", cat: "setup", desc: "Bind MongoDB Moderator role" },
  { cmd: "!setmusicrole", cat: "setup", desc: "Bind MongoDB DJ / Music role" },
  { cmd: "!antinukestatus", cat: "setup", desc: "View 60s AntiNuke shield state" },
];

const STRIKE_LADDER = [
  {
    tier: 1,
    badge: "Strike 1",
    badgeClass: "bg-amber-400/12 text-amber-300 border-amber-400/25",
    title: "DM Warning",
    desc: "Official warning sent directly to the user's inbox.",
    detail: "Logged with AES-256-GCM encrypted reason in MongoDB warns collection.",
  },
  {
    tier: 2,
    badge: "Strike 2",
    badgeClass: "bg-violet-400/12 text-violet-300 border-violet-400/25",
    title: "15-Minute Timeout",
    desc: "Native Discord timeout — cool down period.",
    detail: "Automatically restricts messaging, reactions, and voice join for 15 minutes.",
  },
  {
    tier: 3,
    badge: "Strike 3",
    badgeClass: "bg-orange-400/12 text-orange-300 border-orange-400/25",
    title: "12-Hour Timeout",
    desc: "Severe final warning before permanent action.",
    detail: "12-hour native Discord communication lock + moderator log channel alert.",
  },
  {
    tier: 4,
    badge: "Strike 4",
    badgeClass: "bg-red-400/12 text-red-300 border-red-400/25",
    title: "Server Kick",
    desc: "User is removed. They may rejoin if allowed.",
    detail: "Executes guild kick after hierarchy verification via Members Intent.",
  },
  {
    tier: 5,
    badge: "Strike 5+",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    title: "Permanent Ban",
    desc: "No appeal. Logged and banned permanently.",
    detail: "Final escalation tier — permanent server ban recorded in audit log.",
  },
];

export default function App() {
  const [stats, setStats] = useState<BotStats | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [cmdCat, setCmdCat] = useState<CmdCategory>("all");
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
      showToast(`Copied ${cmd} to clipboard`);
      window.setTimeout(() => setCopiedCmd(null), 1500);
    } catch {
      showToast(`Command: ${cmd}`);
    }
  };

  const scrollToSection = (tab: NavTab) => {
    setActiveTab(tab);
    const el = document.getElementById(`section-${tab}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleAskAnushka = async (query: string): Promise<string> => {
    const q = query.toLowerCase();
    if (q.includes("strike") || q.includes("warn") || q.includes("escalat")) {
      return "Anushka escalates strikes automatically: 1st DM warn, 2nd 15m timeout, 3rd 12h timeout, 4th kick, 5th permanent ban.";
    }
    if (q.includes("music") || q.includes("play") || q.includes("dj")) {
      return "Use !play, !skip, !pause, !resume, !queue, !loop, and !volume. Bind your DJ role with !setmusicrole.";
    }
    if (q.includes("nuke") || q.includes("raid") || q.includes("protect")) {
      return "AntiNuke monitors mass bans, kicks, channel/role deletions, and webhooks in a 60s window and quarantines offenders.";
    }
    if (q.includes("mod") || q.includes("kick") || q.includes("ban") || q.includes("role")) {
      return "Moderation commands (!kick, !ban, !timeout, !purge) are gated by your MongoDB moderator role via !setmodrole.";
    }
    if (q.includes("stat") || q.includes("server") || q.includes("guild")) {
      return stats
        ? `Tracking ${stats.guilds ?? 0} server(s), ${stats.totalWarnings ?? 0} warnings, and ${stats.antinukeEvents ?? 0} antinuke events.`
        : "Anushka runs 4 core modules with 20+ commands and AES-256-GCM encrypted strike logs.";
    }
    return "Anushka protects your Discord server with 5-tier auto-moderation, AntiNuke, yt-dlp music, and encrypted MongoDB logs.";
  };

  const filteredCommands =
    cmdCat === "all" ? COMMANDS : COMMANDS.filter((c) => c.cat === cmdCat);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#09090f] text-slate-100">
      {/* Ambient Mesh Glow */}
      <div className="pointer-events-none fixed -top-56 -left-32 h-[620px] w-[620px] animate-[float-slow_11s_ease-in-out_infinite] rounded-full bg-[#7c6bff]/12 blur-[130px]" />
      <div className="pointer-events-none fixed top-1/3 -right-40 h-[520px] w-[520px] animate-[float-slow_14s_ease-in-out_infinite_reverse] rounded-full bg-emerald-500/8 blur-[130px]" />

      {/* FLOATING EPHEMERAL GLASS TASKBAR (Top Dock with Right Tabs) */}
      <header className="sticky top-4 z-50 mx-auto max-w-[1000px] px-4">
        <nav
          aria-label="Primary navigation"
          className="glass-dock flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5"
        >
          {/* Left: Brand + Live Pill */}
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 overflow-hidden rounded-full border border-violet-400/50">
              <img
                src="/avatar.jpg"
                alt="Anushka"
                className="h-full w-full object-cover"
              />
            </div>
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Anushka
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 sm:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Operational
            </span>
          </div>

          {/* Right: Interactive Taskbar Tabs + Action */}
          <div className="flex items-center gap-1 sm:gap-1.5">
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
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all duration-200 ${
                    active
                      ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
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
              className="ml-1 inline-flex items-center gap-1 rounded-xl bg-[#7c6bff] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_4px_16px_rgba(124,107,255,0.4)] transition hover:bg-[#6d56f5]"
            >
              <span>Invite</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-[1000px] px-5 pt-10 pb-24">
        {/* HERO */}
        <section id="section-overview" className="pt-8 pb-10 text-center">
          <div className="mx-auto mb-6 h-24 w-24 animate-[pulse-glow_3s_ease-in-out_infinite] overflow-hidden rounded-full border-2 border-violet-400/70">
            <img
              src="/avatar.jpg"
              alt="Anushka"
              className="block h-full w-full object-cover"
            />
          </div>

          <h1 className="font-display mx-auto mb-4 max-w-2xl text-4xl font-extrabold tracking-[-0.03em] text-white sm:text-5xl">
            Anushka Discord Bot
          </h1>
          <p className="mx-auto mb-8 max-w-[560px] text-base leading-relaxed text-slate-400">
            Autonomous Discord moderation, 5-tier strike escalation, 60-second
            AntiNuke protection, yt-dlp voice playback, and AES-256-GCM
            encrypted MongoDB role control.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#7c6bff] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(124,107,255,0.4)] transition hover:-translate-y-0.5 hover:bg-[#6d56f5]"
            >
              <Plus className="h-4 w-4" />
              Add to Server
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:-translate-y-0.5 hover:border-violet-400/40"
            >
              <Star className="h-4 w-4 text-amber-300" />
              View on GitHub
            </a>
          </div>
        </section>

        {/* INTERACTIVE ASK ANUSHKA ORB (Focal Motion Moment) */}
        <section className="mb-14">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-lg font-bold tracking-tight text-white">
              <Sparkles className="h-4 w-4 text-violet-400" />
              Ask Anushka
            </h2>
            <span className="text-xs text-slate-400">
              Type a question &amp; press Enter to trigger the 3D morphing orb
            </span>
          </div>

          <div className="glass-panel overflow-hidden rounded-3xl">
            <MorphOrb forceMotion onSubmit={handleAskAnushka} minThinkMs={2400} />
          </div>

          {/* Quick Hint Chips */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
            <span>Try asking:</span>
            {["strikes", "antinuke", "music", "moderation", "stats"].map((hint) => (
              <button
                key={hint}
                type="button"
                onClick={() => copyCommand(hint)}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-violet-300 transition hover:border-violet-400/40 hover:bg-white/[0.07]"
              >
                {hint}
              </button>
            ))}
          </div>
        </section>

        {/* TELEMETRY STRIP (Tabular Nums) */}
        <section className="mb-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{stats ? "Active Servers" : "Core Modules"}</span>
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="font-display mt-2 text-2xl font-bold tabular-nums text-white">
              {stats?.guilds ?? 4}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Commands</span>
              <Terminal className="h-3.5 w-3.5 text-violet-400" />
            </div>
            <div className="font-display mt-2 text-2xl font-bold tabular-nums text-white">
              20+
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Strike Tiers</span>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <div className="font-display mt-2 text-2xl font-bold tabular-nums text-white">
              5
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Encryption</span>
              <Lock className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="font-display mt-2 text-2xl font-bold tabular-nums text-white">
              AES-256
            </div>
          </div>
        </section>

        {/* MODULES */}
        <section id="section-modules" className="mb-14 scroll-mt-24">
          <h2 className="font-display mb-5 text-xl font-bold tracking-tight text-white">
            Core Modules
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="group glass-panel rounded-2xl p-6 transition-colors hover:border-violet-400/35">
              <div className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
                <div className="mb-3 inline-flex rounded-xl border border-violet-400/20 bg-violet-400/10 p-2.5 text-violet-300">
                  <Shield className="h-5 w-5" />
                </div>
                <h3 className="font-display mb-1.5 text-base font-semibold text-white">
                  Moderation
                </h3>
                <p className="text-sm leading-relaxed text-slate-400">
                  Kick, ban, unban, native timeout, untimeout, and message purge
                  — gated behind a dynamic moderator role stored in MongoDB.
                </p>
              </div>
            </div>

            <div className="group glass-panel rounded-2xl p-6 transition-colors hover:border-amber-400/35">
              <div className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
                <div className="mb-3 inline-flex rounded-xl border border-amber-400/20 bg-amber-400/10 p-2.5 text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h3 className="font-display mb-1.5 text-base font-semibold text-white">
                  AutoMod &amp; Escalation
                </h3>
                <p className="text-sm leading-relaxed text-slate-400">
                  Warn members and let Anushka automatically escalate across 5
                  punishment tiers with AES-256-GCM encrypted strike reasons.
                </p>
              </div>
            </div>

            <div className="group glass-panel rounded-2xl p-6 transition-colors hover:border-rose-400/35">
              <div className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
                <div className="mb-3 inline-flex rounded-xl border border-rose-400/20 bg-rose-400/10 p-2.5 text-rose-300">
                  <Siren className="h-5 w-5" />
                </div>
                <h3 className="font-display mb-1.5 text-base font-semibold text-white">
                  AntiNuke Shield
                </h3>
                <p className="text-sm leading-relaxed text-slate-400">
                  Passively monitors mass bans, kicks, channel &amp; role
                  deletions, and webhook creation in a 60s rolling window.
                </p>
              </div>
            </div>

            <div className="group glass-panel rounded-2xl p-6 transition-colors hover:border-emerald-400/35">
              <div className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
                <div className="mb-3 inline-flex rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-2.5 text-emerald-300">
                  <Music className="h-5 w-5" />
                </div>
                <h3 className="font-display mb-1.5 text-base font-semibold text-white">
                  Music Playback
                </h3>
                <p className="text-sm leading-relaxed text-slate-400">
                  Play, skip, pause, queue, loop, and control volume via yt-dlp
                  with per-guild queues and dynamic DJ role checks.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE STRIKE ESCALATION LADDER */}
        <section id="section-strikes" className="mb-14 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Strike Escalation Ladder
            </h2>
            <span className="text-xs text-slate-400">
              Click any tier to inspect enforcement behavior
            </span>
          </div>

          <div className="glass-panel rounded-2xl p-3 sm:p-5">
            {STRIKE_LADDER.map((tier, idx) => {
              const active = selectedStrike === tier.tier;
              return (
                <button
                  key={tier.badge}
                  type="button"
                  onClick={() => setSelectedStrike(tier.tier)}
                  className={`flex w-full flex-col gap-2 rounded-xl px-3.5 py-3 text-left transition-all duration-200 ${
                    active
                      ? "bg-white/[0.06] ring-1 ring-white/15"
                      : "hover:bg-white/[0.03]"
                  } ${
                    idx < STRIKE_LADDER.length - 1
                      ? "mb-1"
                      : ""
                  }`}
                >
                  <div className="flex w-full items-center gap-4">
                    <span
                      className={`min-w-[82px] rounded-lg border px-2.5 py-1 text-center text-xs font-semibold tabular-nums ${tier.badgeClass}`}
                    >
                      {tier.badge}
                    </span>
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-slate-100">
                        {tier.title}
                      </div>
                      <div className="text-xs text-slate-400">{tier.desc}</div>
                    </div>
                  </div>
                  {active && (
                    <div className="pl-[98px] text-xs text-violet-300/90">
                      {tier.detail}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* COMMANDS (Filterable + Click-to-Copy Smart Touch) */}
        <section id="section-commands" className="mb-14 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Commands
            </h2>

            <div className="glass-panel flex flex-wrap gap-1 rounded-xl p-1">
              {(["all", "moderation", "automod", "music", "setup"] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCmdCat(cat)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                      cmdCat === cat
                        ? "bg-[#7c6bff] text-white"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredCommands.map((item) => {
              const isCopied = copiedCmd === item.cmd;
              return (
                <button
                  key={item.cmd}
                  type="button"
                  onClick={() => copyCommand(item.cmd)}
                  className="glass-panel group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition hover:border-violet-400/40"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-violet-300">
                      {item.cmd}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {item.desc}
                    </div>
                  </div>
                  <span className="ml-2 text-slate-500 transition group-hover:text-violet-300">
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <footer className="border-t border-white/[0.06] pt-8 text-center text-xs text-slate-500">
          Built by fakeacct0000420-crypto ·{" "}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-violet-300 hover:underline"
          >
            GitHub
          </a>
        </footer>
      </main>

      {/* EPHEMERAL GLASS TOAST */}
      {toast && (
        <div className="glass-dock fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 animate-[toast-pop_0.2s_ease-out_both] items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-slate-100">
          <Check className="h-3.5 w-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
