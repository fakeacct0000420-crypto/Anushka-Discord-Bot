import { useEffect, useState } from "react";
import {
  Shield,
  AlertTriangle,
  Siren,
  Music,
  Star,
  Plus,
  Sparkles,
} from "lucide-react";
import MorphOrb from "@/components/ui/ai-thiking-orb-and-input";

interface BotStats {
  guilds?: number;
  totalWarnings?: number;
  totalStrikes?: number;
  antinukeEvents?: number;
}

const INVITE_URL =
  "https://discord.com/oauth2/authorize?client_id=1558027236291121163&permissions=8&scope=bot%20applications.commands";
const GITHUB_URL =
  "https://github.com/fakeacct0000420-crypto/Anushka-Discord-Bot";

const COMMANDS = [
  "!kick",
  "!ban",
  "!unban",
  "!timeout",
  "!untimeout",
  "!purge",
  "!warn",
  "!strikes",
  "!clearstrikes",
  "!play",
  "!skip",
  "!pause",
  "!resume",
  "!stop",
  "!queue",
  "!loop",
  "!volume",
  "!setmodrole",
  "!setmusicrole",
  "!antinukestatus",
];

const STRIKE_LADDER = [
  {
    badge: "Strike 1",
    badgeClass: "bg-amber-400/10 text-amber-400 border-amber-400/20",
    title: "DM Warning",
    desc: "Official warning sent directly to the user's inbox.",
  },
  {
    badge: "Strike 2",
    badgeClass: "bg-violet-400/10 text-violet-400 border-violet-400/20",
    title: "15-Minute Timeout",
    desc: "Native Discord timeout — cool down period.",
  },
  {
    badge: "Strike 3",
    badgeClass: "bg-orange-400/10 text-orange-400 border-orange-400/20",
    title: "12-Hour Timeout",
    desc: "Severe final warning before permanent action.",
  },
  {
    badge: "Strike 4",
    badgeClass: "bg-red-400/10 text-red-400 border-red-400/20",
    title: "Server Kick",
    desc: "User is removed. They may rejoin if allowed.",
  },
  {
    badge: "Strike 5+",
    badgeClass: "bg-red-600/15 text-red-500 border-red-600/25",
    title: "Permanent Ban",
    desc: "No appeal. Logged and banned permanently.",
  },
];

export default function App() {
  const [stats, setStats] = useState<BotStats | null>(null);

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.guilds === "number") setStats(data);
      })
      .catch(() => {});
  }, []);

  const handleAskAnushka = async (query: string): Promise<string> => {
    const q = query.toLowerCase();
    if (q.includes("strike") || q.includes("warn") || q.includes("escalat")) {
      return "Anushka escalates strikes automatically: 1st DM warn, 2nd 15m timeout, 3rd 12h timeout, 4th kick, 5th permanent ban.";
    }
    if (q.includes("music") || q.includes("play") || q.includes("dj")) {
      return "Use !play, !skip, !pause, !resume, !queue, !loop, and !volume. Set a DJ role with !setmusicrole.";
    }
    if (q.includes("nuke") || q.includes("raid") || q.includes("protect")) {
      return "AntiNuke monitors mass bans, kicks, channel/role deletions, and webhooks in a 60s window and quarantines offenders.";
    }
    if (q.includes("mod") || q.includes("kick") || q.includes("ban") || q.includes("role")) {
      return "Moderation commands (!kick, !ban, !timeout, !purge) are gated by your MongoDB moderator role via !setmodrole.";
    }
    if (q.includes("stat") || q.includes("server") || q.includes("guild")) {
      return stats
        ? `Currently tracking ${stats.guilds ?? 0} server(s), ${stats.totalWarnings ?? 0} warnings, and ${stats.antinukeEvents ?? 0} antinuke events.`
        : "Anushka runs 4 core modules with 20+ commands and AES-256-GCM encrypted strike logs.";
    }
    return "Anushka protects your Discord server with 5-tier auto-moderation, AntiNuke, yt-dlp music, and encrypted MongoDB logs.";
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0d0d14] text-slate-200">
      {/* Ambient glow blobs */}
      <div className="pointer-events-none fixed -top-48 -left-24 h-[600px] w-[600px] rounded-full bg-[#7c6bff] opacity-10 blur-[120px]" />
      <div className="pointer-events-none fixed -bottom-24 -right-24 h-[500px] w-[500px] rounded-full bg-pink-500 opacity-10 blur-[120px]" />

      <div className="relative z-10 mx-auto max-w-[960px] px-6 pt-8 pb-20">
        {/* HERO */}
        <section className="pt-16 pb-12 text-center">
          <div className="mx-auto mb-6 h-24 w-24 animate-[pulse-glow_3s_ease-in-out_infinite] overflow-hidden rounded-full border-[3px] border-[#7c6bff]">
            <img
              src="/avatar.jpg"
              alt="Anushka"
              className="block h-full w-full object-cover"
            />
          </div>
          <h1 className="mb-3 bg-gradient-to-br from-white via-white to-[#a78bfa] bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl">
            Anushka
          </h1>
          <p className="mx-auto mb-7 max-w-[520px] text-base leading-relaxed text-slate-400">
            A fully autonomous Discord moderation bot — strike escalation,
            anti-nuke protection, music playback, and MongoDB-backed dynamic
            roles.
          </p>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-emerald-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Online &amp; Operational
          </span>
        </section>

        {/* INTERACTIVE AI ORB */}
        <section className="mb-12">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">
            <Sparkles className="h-3.5 w-3.5 text-[#a78bfa]" />
            <span>Ask Anushka</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-[#2a2a45] bg-[#13131f]/80">
            <MorphOrb forceMotion onSubmit={handleAskAnushka} minThinkMs={2400} />
          </div>
        </section>

        {/* STATS */}
        <div className="mb-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-5 text-center transition hover:-translate-y-0.5 hover:border-[#7c6bff]">
            <div className="bg-gradient-to-br from-[#7c6bff] to-[#a78bfa] bg-clip-text text-3xl font-extrabold text-transparent">
              {stats?.guilds ?? 4}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {stats ? "Active Servers" : "Core Modules"}
            </div>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-5 text-center transition hover:-translate-y-0.5 hover:border-[#7c6bff]">
            <div className="bg-gradient-to-br from-[#7c6bff] to-[#a78bfa] bg-clip-text text-3xl font-extrabold text-transparent">
              20+
            </div>
            <div className="mt-1 text-xs text-slate-400">Commands</div>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-5 text-center transition hover:-translate-y-0.5 hover:border-[#7c6bff]">
            <div className="bg-gradient-to-br from-[#7c6bff] to-[#a78bfa] bg-clip-text text-3xl font-extrabold text-transparent">
              5
            </div>
            <div className="mt-1 text-xs text-slate-400">Strike Tiers</div>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-5 text-center transition hover:-translate-y-0.5 hover:border-[#7c6bff]">
            <div className="bg-gradient-to-br from-[#7c6bff] to-[#a78bfa] bg-clip-text text-3xl font-extrabold text-transparent">
              60s
            </div>
            <div className="mt-1 text-xs text-slate-400">AntiNuke Window</div>
          </div>
        </div>

        {/* MODULES */}
        <p className="mb-4 text-sm font-semibold tracking-widest text-slate-400 uppercase">
          Modules
        </p>
        <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-6 transition hover:-translate-y-1 hover:border-[#7c6bff] hover:shadow-[0_8px_32px_rgba(124,107,255,0.18)]">
            <Shield className="mb-3 h-7 w-7 text-[#a78bfa]" />
            <h3 className="mb-1.5 text-sm font-semibold text-white">Moderation</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Kick, ban, unban, timeout, untimeout, and purge — all gated behind
              a dynamic moderator role stored in MongoDB.
            </p>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-6 transition hover:-translate-y-1 hover:border-[#7c6bff] hover:shadow-[0_8px_32px_rgba(124,107,255,0.18)]">
            <AlertTriangle className="mb-3 h-7 w-7 text-amber-400" />
            <h3 className="mb-1.5 text-sm font-semibold text-white">AutoMod</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Warn users and watch the bot automatically escalate through 5
              punishment tiers. Full strike history stored per guild.
            </p>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-6 transition hover:-translate-y-1 hover:border-[#7c6bff] hover:shadow-[0_8px_32px_rgba(124,107,255,0.18)]">
            <Siren className="mb-3 h-7 w-7 text-red-400" />
            <h3 className="mb-1.5 text-sm font-semibold text-white">AntiNuke</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Passively monitors mass bans, kicks, channel &amp; role deletions,
              and webhook creation. Quarantines offenders instantly.
            </p>
          </div>
          <div className="rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-6 transition hover:-translate-y-1 hover:border-[#7c6bff] hover:shadow-[0_8px_32px_rgba(124,107,255,0.18)]">
            <Music className="mb-3 h-7 w-7 text-emerald-400" />
            <h3 className="mb-1.5 text-sm font-semibold text-white">Music</h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Play, skip, queue, loop, and control volume. Powered by yt-dlp
              with a per-guild queue system and DJ role check.
            </p>
          </div>
        </div>

        {/* STRIKE LADDER */}
        <p className="mb-4 text-sm font-semibold tracking-widest text-slate-400 uppercase">
          Strike Escalation Ladder
        </p>
        <div className="mb-10 rounded-2xl border border-[#2a2a45] bg-[#1a1a2e] p-6">
          {STRIKE_LADDER.map((tier, idx) => (
            <div
              key={tier.badge}
              className={`flex items-center gap-4 py-3 ${
                idx < STRIKE_LADDER.length - 1
                  ? "border-b border-[#2a2a45]"
                  : ""
              }`}
            >
              <span
                className={`min-w-[76px] rounded-lg border px-2.5 py-1 text-center text-xs font-bold ${tier.badgeClass}`}
              >
                {tier.badge}
              </span>
              <div>
                <div className="text-sm font-medium text-slate-100">
                  {tier.title}
                </div>
                <div className="text-xs text-slate-400">{tier.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* COMMANDS */}
        <p className="mb-4 text-sm font-semibold tracking-widest text-slate-400 uppercase">
          Commands
        </p>
        <div className="mb-10 grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
          {COMMANDS.map((cmd) => (
            <div
              key={cmd}
              className="rounded-xl border border-[#2a2a45] bg-[#13131f] px-3 py-2 text-center font-mono text-xs text-[#a78bfa] transition hover:border-[#7c6bff] hover:bg-[#1a1a2e]"
            >
              {cmd}
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[#7c6bff] to-[#6d56f5] px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_20px_rgba(124,107,255,0.4)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(124,107,255,0.55)]"
          >
            <Star className="h-4 w-4" />
            View on GitHub
          </a>
          <a
            href={INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-[#2a2a45] bg-[#1a1a2e] px-6 py-3 text-sm font-semibold text-slate-200 transition hover:-translate-y-0.5 hover:border-[#7c6bff]"
          >
            <Plus className="h-4 w-4" />
            Add to Server
          </a>
        </div>

        <footer className="mt-14 text-center text-xs text-slate-500">
          Built by fakeacct0000420-crypto ·{" "}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#a78bfa] hover:underline"
          >
            GitHub
          </a>
        </footer>
      </div>
    </div>
  );
}
