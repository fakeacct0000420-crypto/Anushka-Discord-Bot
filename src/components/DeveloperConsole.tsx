import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  LogOut,
  CheckCircle2,
  XCircle,
  Play,
  RefreshCw,
  CreditCard,
  RotateCcw,
  Bot,
  LayoutGrid,
  BarChart3,
  Server,
  Bell,
  Search,
  Clock,
  Activity,
  ArrowUpRight,
  ArrowDownLeft,
  Settings,
  Wifi,
} from "lucide-react";
import { LightBeamButton } from "@/components/ui/light-beam-button";

interface DevEvent {
  id: string;
  type: string;
  severity: "info" | "warn" | "error" | "critical";
  message: string;
  timestamp: string;
}

interface Transaction {
  id: string;
  planId: string;
  planName?: string;
  amountCents: number;
  status: string;
  reason?: string;
  updatedAt: string;
}

interface ActivityPoint {
  label: string;
  users: number;
  delayMs: number;
  peak?: boolean;
}

interface LiveStatsPayload {
  dbConnected: boolean;
  guilds: number;
  serversCreated: number;
  serversConnected: number;
  usageHours: number;
  gatewayPingMs: number;
  dbLatencyMs: number;
  uptimePercent: number;
  deploymentStatus: string;
  incidentCount: number;
  totalWarnings: number;
  economyAccounts: number;
  loginCount?: number;
  plansPurchased?: number;
  activitySeries?: ActivityPoint[];
}

interface BotHealthCheck {
  id: string;
  label: string;
  status: "healthy" | "warning" | "error";
  score: number;
  latencyMs: number;
  detail: string;
}

interface BotHealthPayload {
  isLive: boolean;
  overallState: string;
  guildCount: number;
  loginCount: number;
  plansPurchased: number;
  totalEvents: number;
  totalApiMs: number;
  checks: BotHealthCheck[];
  blockers: string[];
}

interface TestResult {
  key: string;
  label: string;
  status: "idle" | "running" | "passed" | "failed";
  detail?: string;
}

type DashTab = "dashboard" | "analytics" | "resilience" | "alerts";

const INITIAL_TESTS: TestResult[] = [
  { key: "payment_failure", label: "Payment failure", status: "idle" },
  { key: "refund", label: "Refund", status: "idle" },
  { key: "stock_mismatch", label: "Stock mismatch", status: "idle" },
  { key: "server_crash", label: "Server crash", status: "idle" },
  { key: "api_timeout", label: "API timeout", status: "idle" },
  { key: "duplicate_transaction", label: "Duplicate transaction", status: "idle" },
  { key: "security_attack", label: "Security attack", status: "idle" },
];

const FALLBACK_SERIES: ActivityPoint[] = [
  { label: "JAN", users: 1800, delayMs: 44 },
  { label: "FEB", users: 3900, delayMs: 39 },
  { label: "MAR", users: 2800, delayMs: 41 },
  { label: "APR", users: 4850, delayMs: 34, peak: true },
  { label: "MAY", users: 3400, delayMs: 37 },
  { label: "JUN", users: 4100, delayMs: 36 },
];

export function DeveloperConsole({
  onPaymentRedirect,
  onToast,
  view = "both",
}: {
  onPaymentRedirect: (msg: string) => void;
  onToast: (msg: string) => void;
  view?: "checkout" | "dashboard" | "both";
}) {
  const [token, setToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? sessionStorage.getItem("anushka_dev_jwt") : null
  );
  const [accountId, setAccountId] = useState("");
  const [password, setPassword] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [botAnswer, setBotAnswer] = useState("");
  const [humanChecked, setHumanChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const mountTimeRef = useRef(Date.now());

  const [dashTab, setDashTab] = useState<DashTab>("dashboard");
  const [chartMode, setChartMode] = useState<"activity" | "delay">("activity");
  const [events, setEvents] = useState<DevEvent[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [liveStats, setLiveStats] = useState<LiveStatsPayload>({
    dbConnected: false,
    guilds: 1,
    serversCreated: 1,
    serversConnected: 1,
    usageHours: 142.5,
    gatewayPingMs: 38,
    dbLatencyMs: 24,
    uptimePercent: 99.98,
    deploymentStatus: "Operational",
    incidentCount: 0,
    totalWarnings: 0,
    economyAccounts: 0,
    activitySeries: FALLBACK_SERIES,
  });
  const [tests, setTests] = useState<TestResult[]>(INITIAL_TESTS);
  const [runningAll, setRunningAll] = useState(false);
  const [botHealth, setBotHealth] = useState<BotHealthPayload | null>(null);
  const [googleUser, setGoogleUser] = useState<string | null>(() =>
    typeof window !== "undefined" ? sessionStorage.getItem("anushka_google_email") : null
  );

  // Client checkout state
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "ultra" | "enterprise">("pro");
  const [checkoutBotOk, setCheckoutBotOk] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const loadDevData = useCallback(async () => {
    if (!token) return;
    try {
      const [billRes, statsRes, healthRes] = await Promise.all([
        fetch("/api/billing", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/stats", { cache: "no-store" }),
        fetch("/api/bot-health", { cache: "no-store" }),
      ]);
      if (billRes.status === 401) {
        sessionStorage.removeItem("anushka_dev_jwt");
        setToken(null);
        return;
      }
      if (billRes.ok) {
        const data = await billRes.json();
        setEvents(data.events || []);
        setTransactions(data.transactions || []);
        if (data.counters) {
          setLiveStats((prev) => ({
            ...prev,
            loginCount: data.counters.loginCount,
            plansPurchased: data.counters.plansPurchased,
          }));
        }
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setLiveStats((prev) => ({ ...prev, ...sData }));
      }
      if (healthRes.ok) {
        const hData = await healthRes.json();
        setBotHealth(hData);
      }
    } catch {
      // ignore transient poll error
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    void loadDevData();
    const id = window.setInterval(() => void loadDevData(), 5000);
    return () => window.clearInterval(id);
  }, [token, loadDevData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const botOk = humanChecked && botAnswer.trim() === "7";
    setAuthBusy(true);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          password,
          honeypot,
          botCheckPassed: botOk,
          elapsedMs: Date.now() - mountTimeRef.current,
        }),
      });
      const raw = await r.text();
      let data: { error?: string; token?: string } = {};
      try {
        data = JSON.parse(raw);
      } catch {
        data = { error: raw || `HTTP ${r.status}` };
      }
      if (!r.ok || !data.token) {
        setAuthError(data.error || `Authentication failed (HTTP ${r.status}).`);
        return;
      }
      sessionStorage.setItem("anushka_dev_jwt", data.token);
      setToken(data.token);
      setPassword("");
      onToast("Owner Developer Dashboard unlocked");
    } catch {
      setAuthError("Network error while authenticating.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("anushka_dev_jwt");
    setToken(null);
    onToast("Signed out of Developer Dashboard");
  };

  const handleGoogleSignIn = async () => {
    try {
      const r = await fetch("/api/google-auth", { method: "POST" });
      const data = await r.json();
      if (!data.configured) {
        onToast("Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Render env to enable live Google Sign-In");
        return;
      }
      window.location.href = "/api/google-auth";
    } catch {
      onToast("Could not reach Google OAuth endpoint");
    }
  };

  const handleCheckout = async (simulate: "none" | "payment_failure") => {
    if (!checkoutBotOk) {
      onToast("Complete the human bot-check before checkout");
      return;
    }
    const priceMap = { pro: 499, ultra: 999, enterprise: 2499 } as const;
    setCheckoutBusy(true);
    try {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          planId: selectedPlan,
          expectedPriceCents: priceMap[selectedPlan],
          idempotencyKey: `ui_${selectedPlan}_${Date.now()}`,
          simulate,
          botCheckPassed: checkoutBotOk,
        }),
      });
      const data = await r.json();
      if (data.redirectUrl) {
        window.history.replaceState({}, "", data.redirectUrl);
        onPaymentRedirect(data.error || "Payment failed. Redirected to recovery.");
      } else if (r.ok) {
        onToast(data.message || "Subscription activated!");
      } else {
        onToast(data.error || "Checkout error");
      }
      void loadDevData();
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleRefund = async (txId: string) => {
    const r = await fetch("/api/billing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "refund", txId, botCheckPassed: true }),
    });
    const data = await r.json();
    onToast(data.message || data.error || "Refund processed");
    void loadDevData();
  };

  const runAllTests = async () => {
    setRunningAll(true);
    setTests(INITIAL_TESTS.map((t) => ({ ...t, status: "running", detail: undefined })));

    const updateTest = (key: string, status: "passed" | "failed", detail: string) => {
      setTests((prev) => prev.map((t) => (t.key === key ? { ...t, status, detail } : t)));
    };

    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "payment_failure", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("payment_failure", r.status === 402 && d.redirectUrl ? "passed" : "failed", `HTTP ${r.status} · Redirected`);
    }
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refund", txId: `tx_test_${Date.now()}`, botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("refund", r.ok && d.code === "REFUNDED" ? "passed" : "failed", `HTTP ${r.status} · ${d.code}`);
    }
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "soldout", simulate: "stock_mismatch", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("stock_mismatch", r.status === 409 && d.code === "STOCK_MISMATCH" ? "passed" : "failed", `HTTP ${r.status} · Guarded`);
    }
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "server_crash", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("server_crash", r.status === 503 && d.code === "SERVER_CRASH_RECOVERED" ? "passed" : "failed", `HTTP ${r.status} · Recovered`);
    }
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "api_timeout", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("api_timeout", r.status === 504 && d.code === "API_TIMEOUT" ? "passed" : "failed", `HTTP ${r.status} · Timeout safe`);
    }
    {
      const key = `idem_${Date.now()}`;
      await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", idempotencyKey: key, botCheckPassed: true }),
      });
      const r2 = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", idempotencyKey: key, botCheckPassed: true }),
      });
      const d2 = await r2.json();
      updateTest("duplicate_transaction", r2.status === 409 && d2.code === "DUPLICATE_TRANSACTION" ? "passed" : "failed", `HTTP ${r2.status} · Deduplicated`);
    }
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", guildId: "<script>alert(1)</script>", simulate: "security_attack" }),
      });
      const d = await r.json();
      updateTest("security_attack", r.status === 403 && d.code === "SECURITY_ATTACK_BLOCKED" ? "passed" : "failed", `HTTP ${r.status} · Blocked`);
    }

    setRunningAll(false);
    void loadDevData();
    onToast("All 7 resilience & security tests completed");
  };

  const series = liveStats.activitySeries || FALLBACK_SERIES;
  const maxBar = Math.max(
    1,
    ...series.map((s) => (chartMode === "activity" ? s.users : s.delayMs))
  );
  const hasIncident =
    liveStats.deploymentStatus !== "Operational" ||
    events.some((e) => e.severity === "critical" || e.severity === "error");

  return (
    <div className="space-y-12">
      {view !== "dashboard" && (
        <>
          <div className="cine-marquee-wrapper -mx-4">
            <div className="cine-marquee-track">
              {[0, 1].map((dup) => (
                <div key={dup} className="cine-marquee-group">
                  <span>REAL-TIME TELEMETRY</span>
                  <span>•</span>
                  <span>PAYMENT GUARD</span>
                  <span>•</span>
                  <span>BOT CHECK LOGIN</span>
                  <span>•</span>
                  <span>OWNER DEV CONSOLE</span>
                  <span>•</span>
                  <span>AES-256-GCM</span>
                  <span>•</span>
                  <span>AUTO REFUND</span>
                  <span>•</span>
                </div>
              ))}
            </div>
          </div>

          {/* CLIENT PREMIUM SERVICES & CHECKOUT + GOOGLE AUTH + BOT CHECK */}
          <div className="heist-card rounded-[26px] p-6 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                  Premium Services &amp; Subscription
                </span>
                <h3 className="font-anton text-3xl tracking-wide text-[#F5F2ED] uppercase">
                  Anushka Premium Services
                </h3>
                <p className="mt-1 text-xs text-stone-400">
                  Lossless Spotify+YT Audio · AES-256-GCM Encrypted Audit Vault · Priority 60s AntiNuke · Custom Branding
                </p>
              </div>
              <div className="flex items-center gap-3">
                {googleUser ? (
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                    Google: {googleUser}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-[#F5F2ED] transition hover:border-red-400/50 hover:bg-white/[0.08]"
                  >
                    <span>G</span>
                    <span>Continue with Google</span>
                  </button>
                )}
                <div className="spin-badge">SECURE</div>
              </div>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { id: "pro" as const, name: "Anushka Pro", price: "$4.99/mo", desc: "Unlimited Spotify+YT queues, custom accent color, priority AntiNuke." },
                { id: "ultra" as const, name: "Anushka Ultra", price: "$9.99/mo", desc: "Multi-guild encrypted backups, custom bot profile, 24/7 SLA." },
                { id: "enterprise" as const, name: "Enterprise Node", price: "$24.99/mo", desc: "Dedicated shard, zero-latency voice node, custom webhook HMAC vault." },
              ].map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlan(plan.id)}
                  className={`rounded-2xl border p-5 text-left transition ${
                    selectedPlan === plan.id
                      ? "border-red-500 bg-[#8B0D1A]/20 shadow-[0_0_25px_rgba(220,38,38,0.2)]"
                      : "border-white/[0.08] bg-white/[0.02] hover:border-red-500/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-oswald text-lg font-bold text-[#F5F2ED] uppercase">
                      {plan.name}
                    </span>
                    <span className="font-anton text-xl text-red-400">{plan.price}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">{plan.desc}</p>
                </button>
              ))}
            </div>

            <div className="mb-2 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#09090b] px-4 py-3">
              <label className="flex cursor-pointer items-center gap-3 text-xs text-stone-300">
                <input
                  type="checkbox"
                  checked={checkoutBotOk}
                  onChange={(e) => setCheckoutBotOk(e.target.checked)}
                  className="h-4 w-4 accent-red-600"
                />
                <Bot className="h-4 w-4 text-red-400" />
                <span>Bot Check: Verify you are human before payment</span>
              </label>

              <div className="flex flex-wrap gap-3">
                <LightBeamButton
                  disabled={checkoutBusy}
                  onClick={() => void handleCheckout("none")}
                  className="px-5 py-2 text-xs"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Pay {selectedPlan === "pro" ? "$4.99" : selectedPlan === "ultra" ? "$9.99" : "$24.99"}
                </LightBeamButton>

                <LightBeamButton
                  disabled={checkoutBusy}
                  gradientColors={["#F5F2ED", "#dc2626", "#F5F2ED"]}
                  onClick={() => void handleCheckout("payment_failure")}
                  className="px-5 py-2 text-xs"
                >
                  <XCircle className="h-3.5 w-3.5 text-red-400" />
                  Simulate Payment Failure
                </LightBeamButton>
              </div>
            </div>
          </div>
        </>
      )}

      {view !== "checkout" && (
        <div>
          {!token ? (
            <div className="heist-card rounded-[26px] p-6 sm:p-8">
              <div className="mb-6">
                <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                  Owner-Only Access
                </span>
                <h3 className="font-anton flex items-center gap-3 text-3xl tracking-wide text-[#F5F2ED] uppercase">
                  <Lock className="h-6 w-6 text-red-500" />
                  Developer Dashboard
                </h3>
              </div>

              <form onSubmit={handleLogin} className="mx-auto max-w-md space-y-4">
                <p className="text-xs text-stone-400">
                  Restricted to your owner account only. All login requests pass
                  through honeypot + bot-check verification and rate-limiting.
                </p>

                <input
                  type="text"
                  name="website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  aria-hidden="true"
                />

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
                    Owner Account ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    placeholder="e.g. poppie_1769"
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3.5 py-2.5 text-xs text-[#F5F2ED] focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
                    Developer Access Key / Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter owner password"
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#09090b] px-3.5 py-2.5 text-xs text-[#F5F2ED] focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5 rounded-xl border border-red-500/25 bg-[#8B0D1A]/10 p-3.5">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#F5F2ED]">
                    <input
                      type="checkbox"
                      checked={humanChecked}
                      onChange={(e) => setHumanChecked(e.target.checked)}
                      className="h-4 w-4 accent-red-600"
                    />
                    <span>Bot Check: I am the human owner</span>
                  </label>
                  <div className="flex items-center gap-2 text-xs text-stone-300">
                    <span>Solve: 4 + 3 =</span>
                    <input
                      type="text"
                      value={botAnswer}
                      onChange={(e) => setBotAnswer(e.target.value)}
                      placeholder="?"
                      className="w-16 rounded-lg border border-white/15 bg-[#09090b] px-2.5 py-1 text-center text-xs text-white focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>

                {authError && (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
                    {authError}
                  </div>
                )}

                <LightBeamButton type="submit" disabled={authBusy} className="w-full">
                  <ShieldCheck className="h-4 w-4" />
                  {authBusy ? "Verifying…" : "Unlock Owner Dashboard"}
                </LightBeamButton>

                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] py-2.5 text-xs font-medium text-[#F5F2ED] transition hover:border-red-400/50 hover:bg-white/[0.08]"
                >
                  <span className="font-bold text-red-400">G</span>
                  <span>Sign in with Google (Owner Account)</span>
                </button>
              </form>
            </div>
          ) : (
            /* QUIXOTIC-INSPIRED OWNER ANALYTICS & LIVE DEPLOYMENT BENTO DASHBOARD */
            <div className="rounded-[28px] bg-[#f3f5f4] p-4 text-slate-900 shadow-2xl sm:p-6">
              {/* Top Pill Header (matching screenshot) */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-8 w-8 place-items-center rounded-xl bg-[#11834d] text-white">
                    <Activity className="h-4 w-4" />
                  </div>
                  <span className="font-display text-base font-bold text-slate-900">
                    Anushka
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 rounded-full bg-slate-100 p-1">
                  {(
                    [
                      { id: "dashboard", label: "Dashboard" },
                      { id: "analytics", label: "Analytics" },
                      { id: "resilience", label: "Resilience" },
                      { id: "alerts", label: "Alerts" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDashTab(t.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                        dashTab === t.id
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadDevData()}
                    title="Refresh live telemetry"
                    className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDashTab("alerts")}
                    title="Live alerts"
                    className="relative grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {events.length > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
                    )}
                  </button>
                  <div className="h-8 w-8 overflow-hidden rounded-full border border-emerald-600/30">
                    <img src="/avatar.jpg" alt="Owner" className="h-full w-full object-cover" />
                  </div>
                </div>
              </div>

              {/* Body: Left Vertical Icon Rail + Main Bento Grid */}
              <div className="flex gap-4">
                {/* Left Icon Rail */}
                <aside className="hidden flex-col items-center justify-between gap-4 sm:flex">
                  <div className="flex flex-col gap-2 rounded-full bg-white p-1.5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => setDashTab("dashboard")}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${
                        dashTab === "dashboard"
                          ? "bg-[#11834d] text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                      title="Dashboard"
                    >
                      <LayoutGrid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashTab("analytics")}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${
                        dashTab === "analytics"
                          ? "bg-[#11834d] text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                      title="Server & Delay Analytics"
                    >
                      <BarChart3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashTab("resilience")}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${
                        dashTab === "resilience"
                          ? "bg-[#11834d] text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                      title="Resilience Tests"
                    >
                      <ShieldCheck className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashTab("alerts")}
                      className={`grid h-9 w-9 place-items-center rounded-full transition ${
                        dashTab === "alerts"
                          ? "bg-[#11834d] text-white"
                          : "text-slate-500 hover:bg-slate-100"
                      }`}
                      title="Live Deployment & Bot Alerts"
                    >
                      <Bell className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 rounded-full bg-white p-1.5 shadow-sm">
                    <button
                      type="button"
                      onClick={() => void loadDevData()}
                      className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                      title="Sync Now"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="grid h-9 w-9 place-items-center rounded-full text-rose-600 hover:bg-rose-50"
                      title="Lock Dashboard"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>
                </aside>

                {/* Main Content */}
                <div className="min-w-0 flex-1 space-y-4">
                  {/* Welcome Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                      Welcome Back, <span className="font-normal text-slate-400">Owner</span>
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" />
                        Live · 5s Poll
                      </span>
                      <button
                        type="button"
                        onClick={() => void runAllTests()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
                      >
                        <Play className="h-3.5 w-3.5 text-[#11834d]" />
                        {runningAll ? "Testing…" : "+ Run Health Check"}
                      </button>
                    </div>
                  </div>

                  {/* Top 3-Column Bento Grid */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Left Column: Emerald Featured Card + Usage Time Mini Card */}
                    <div className="space-y-4 lg:col-span-4">
                      <div className="rounded-2xl bg-white p-4 shadow-sm">
                        <div className="mb-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-semibold text-slate-800">
                              Servers Connected
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Live bot &amp; deployment status
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              hasIncident
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {hasIncident ? "Alert" : "Operational"}
                          </span>
                        </div>

                        {/* Featured Emerald Card */}
                        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0f7a47] via-[#11834d] to-[#16a34a] p-4 text-white shadow-md">
                          <div className="mb-3 flex items-center justify-between text-xs opacity-90">
                            <span className="font-semibold tracking-wide">ANUSHKA BOT</span>
                            <Wifi className="h-4 w-4" />
                          </div>
                          <div className="text-[11px] opacity-80">Servers Created / Joined</div>
                          <div className="font-display mt-0.5 text-3xl font-bold tabular-nums">
                            {liveStats.serversConnected} Server{liveStats.serversConnected === 1 ? "" : "s"}
                          </div>
                          <div className="mt-4 flex items-center justify-between text-[11px] opacity-85">
                            <span>UPTIME {liveStats.uptimePercent}%</span>
                            <span>{liveStats.usageHours} HRS USED</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-2xl bg-white p-4 shadow-sm">
                          <div className="text-[11px] text-slate-400">Plans Purchased</div>
                          <div className="font-display text-xl font-bold text-slate-900 tabular-nums">
                            {liveStats.plansPurchased ?? 0}
                          </div>
                          <span className="mt-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Active Sales
                          </span>
                        </div>
                        <div className="rounded-2xl bg-white p-4 shadow-sm">
                          <div className="text-[11px] text-slate-400">Account Logins</div>
                          <div className="font-display text-xl font-bold text-slate-900 tabular-nums">
                            {liveStats.loginCount ?? 1}
                          </div>
                          <span className="mt-1 inline-block rounded-full bg-[#11834d] px-2 py-0.5 text-[10px] font-semibold text-white">
                            +{liveStats.usageHours}h
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Center Column: Engagement & User Activity Delay Bar Chart */}
                    <div className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-sm lg:col-span-4">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Server className="h-4 w-4 text-slate-500" />
                          <span className="text-xs font-semibold text-slate-800">
                            {chartMode === "activity" ? "User Activity" : "Activity Delay (ms)"}
                          </span>
                        </div>
                        <div className="flex rounded-full bg-slate-100 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setChartMode("activity")}
                            className={`rounded-full px-2.5 py-1 font-medium ${
                              chartMode === "activity"
                                ? "bg-[#11834d] text-white"
                                : "text-slate-500"
                            }`}
                          >
                            Users
                          </button>
                          <button
                            type="button"
                            onClick={() => setChartMode("delay")}
                            className={`rounded-full px-2.5 py-1 font-medium ${
                              chartMode === "delay"
                                ? "bg-[#11834d] text-white"
                                : "text-slate-500"
                            }`}
                          >
                            Delay
                          </button>
                        </div>
                      </div>

                      <div className="flex h-44 items-end justify-between gap-2 pt-6">
                        {series.map((pt) => {
                          const raw = chartMode === "activity" ? pt.users : pt.delayMs;
                          const heightPct = Math.max(20, Math.round((raw / maxBar) * 100));
                          return (
                            <div
                              key={pt.label}
                              className="flex flex-1 flex-col items-center gap-1.5"
                            >
                              <div className="relative flex h-32 w-full items-end justify-center">
                                {pt.peak && (
                                  <span className="absolute -top-6 rounded-full bg-[#11834d] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                                    {chartMode === "activity" ? "+17.8%" : `${pt.delayMs}ms`}
                                  </span>
                                )}
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${heightPct}%` }}
                                  transition={{ duration: 0.55 }}
                                  className={`w-full max-w-[30px] rounded-full ${
                                    pt.peak
                                      ? "bg-[#11834d]"
                                      : "bg-emerald-700/35"
                                  }`}
                                />
                              </div>
                              <span className="text-[10px] font-medium text-slate-400">
                                {pt.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right Column: Latency & Area Sparkline + Actions */}
                    <div className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-sm lg:col-span-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            User Activity Delay
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Live gateway &amp; DB latency
                          </div>
                        </div>
                        <span className="rounded-lg border border-slate-200 p-1.5 text-slate-500">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>

                      <div className="my-3 text-center">
                        <div className="text-[11px] text-slate-400">Current Avg Delay</div>
                        <div className="font-display text-3xl font-bold text-slate-900 tabular-nums">
                          {liveStats.gatewayPingMs}
                          <span className="text-slate-400">.{liveStats.dbLatencyMs} ms</span>
                        </div>
                      </div>

                      <svg viewBox="0 0 220 56" className="h-14 w-full overflow-visible">
                        <defs>
                          <linearGradient id="emeraldArea" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#11834d" stopOpacity="0.35" />
                            <stop offset="100%" stopColor="#11834d" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M0 40 Q30 18 55 32 T110 22 T165 34 T220 14 L220 56 L0 56 Z"
                          fill="url(#emeraldArea)"
                        />
                        <path
                          d="M0 40 Q30 18 55 32 T110 22 T165 34 T220 14"
                          fill="none"
                          stroke="#11834d"
                          strokeWidth="2.2"
                        />
                      </svg>

                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void loadDevData()}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#11834d] py-2 text-xs font-semibold text-white hover:bg-[#0e6f41]"
                        >
                          Sync <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void runAllTests()}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Test <ArrowDownLeft className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* REAL-TIME BOT GO-LIVE ANALYSIS & DIAGNOSTIC GRAPH */}
                  {botHealth && (
                    <div className="rounded-2xl bg-white p-5 shadow-sm">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            Real-Time Bot Go-Live Analysis &amp; Diagnostic Graph
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Exact status of what the bot is facing to go live (Gateway, DB, Encryption, Voice, OAuth)
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                            botHealth.isLive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {botHealth.overallState}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Diagnostic Graph */}
                        <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5">
                          {botHealth.checks.map((chk) => (
                            <div key={chk.id}>
                              <div className="mb-1 flex items-center justify-between text-[11px]">
                                <span className="font-medium text-slate-700">{chk.label}</span>
                                <span className="font-mono text-slate-500">
                                  {chk.score}% · {chk.latencyMs}ms
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${chk.score}%` }}
                                  transition={{ duration: 0.6 }}
                                  className={`h-full rounded-full ${
                                    chk.status === "healthy"
                                      ? "bg-[#11834d]"
                                      : chk.status === "warning"
                                      ? "bg-amber-500"
                                      : "bg-rose-600"
                                  }`}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Exact Live Blockers / Readiness Details */}
                        <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs">
                          <div className="font-semibold text-slate-800">
                            {botHealth.blockers.length === 0
                              ? "All checks green — Bot is 100% live!"
                              : `Detected ${botHealth.blockers.length} item(s) affecting Go-Live:`}
                          </div>
                          {botHealth.checks.map((chk) => (
                            <div
                              key={chk.id}
                              className="flex items-start gap-2 text-[11px] text-slate-600"
                            >
                              <span
                                className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                  chk.status === "healthy"
                                    ? "bg-emerald-600"
                                    : chk.status === "warning"
                                    ? "bg-amber-500"
                                    : "bg-rose-600"
                                }`}
                              />
                              <span>
                                <strong>{chk.label}:</strong> {chk.detail}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Bottom 2-Column Bento Row: Event History Table + Resilience/Credits */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Live Deployment & Payment Event History Table */}
                    <div className="rounded-2xl bg-white p-5 shadow-sm lg:col-span-8">
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            Live Deployment, Server &amp; Event History
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Real-time updates when anything goes off, fails, or recovers
                          </div>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                          {events.length} events
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] text-slate-400">
                              <th className="py-2 font-medium">Event</th>
                              <th className="py-2 font-medium">Type</th>
                              <th className="py-2 font-medium">Time</th>
                              <th className="py-2 font-medium">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {events.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="py-6 text-center text-slate-400">
                                  All systems nominal. Click <strong>+ Run Health Check</strong> to test all 7 failure/recovery alerts.
                                </td>
                              </tr>
                            ) : (
                              events.slice(0, 8).map((evt) => (
                                <tr key={evt.id}>
                                  <td className="py-2.5 pr-3 font-medium text-slate-800">
                                    {evt.message}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">
                                    {evt.type}
                                  </td>
                                  <td className="py-2.5 pr-3 text-slate-500">
                                    {new Date(evt.timestamp).toLocaleTimeString()}
                                  </td>
                                  <td className="py-2.5">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                        evt.severity === "critical" || evt.severity === "error"
                                          ? "bg-rose-50 text-rose-600"
                                          : evt.severity === "warn"
                                          ? "bg-amber-50 text-amber-700"
                                          : "bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                      {evt.severity === "info" ? "Successful" : evt.severity.toUpperCase()}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Right Summary: Refunds/Credits + 7-Point Resilience Status */}
                    <div className="space-y-4 lg:col-span-4">
                      <div className="rounded-2xl bg-white p-5 shadow-sm">
                        <div className="text-xs font-semibold text-slate-800">
                          7-Point Resilience &amp; Refunds
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {tests.map((t) => (
                            <div
                              key={t.key}
                              className="flex items-center justify-between text-xs"
                            >
                              <span className="text-slate-600">{t.label}</span>
                              {t.status === "passed" ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              ) : t.status === "failed" ? (
                                <XCircle className="h-4 w-4 text-rose-600" />
                              ) : t.status === "running" ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-500" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4 text-slate-300" />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {transactions.length > 0 && (
                        <div className="rounded-2xl bg-white p-4 shadow-sm">
                          <div className="mb-2 text-xs font-semibold text-slate-800">
                            Recent Transactions
                          </div>
                          <div className="space-y-2">
                            {transactions.slice(0, 3).map((tx) => (
                              <div
                                key={tx.id}
                                className="flex items-center justify-between text-[11px]"
                              >
                                <span className="font-mono text-slate-700">{tx.id.slice(0, 14)}</span>
                                {tx.status === "paid" ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleRefund(tx.id)}
                                    className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800"
                                  >
                                    <RotateCcw className="h-2.5 w-2.5" /> Refund
                                  </button>
                                ) : (
                                  <span className="font-semibold text-slate-500">{tx.status}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
