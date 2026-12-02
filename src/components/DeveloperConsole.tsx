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

interface TestResult {
  key: string;
  label: string;
  status: "idle" | "running" | "passed" | "failed";
  detail?: string;
}

const INITIAL_TESTS: TestResult[] = [
  { key: "payment_failure", label: "Payment failure", status: "idle" },
  { key: "refund", label: "Refund", status: "idle" },
  { key: "stock_mismatch", label: "Stock mismatch", status: "idle" },
  { key: "server_crash", label: "Server crash", status: "idle" },
  { key: "api_timeout", label: "API timeout", status: "idle" },
  { key: "duplicate_transaction", label: "Duplicate transaction", status: "idle" },
  { key: "security_attack", label: "Security attack", status: "idle" },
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

  const [events, setEvents] = useState<DevEvent[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [tests, setTests] = useState<TestResult[]>(INITIAL_TESTS);
  const [runningAll, setRunningAll] = useState(false);

  // Client checkout state
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "ultra">("pro");
  const [checkoutBotOk, setCheckoutBotOk] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const loadDevData = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch("/api/billing", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.status === 401) {
        sessionStorage.removeItem("anushka_dev_jwt");
        setToken(null);
        return;
      }
      if (r.ok) {
        const data = await r.json();
        setEvents(data.events || []);
        setTransactions(data.transactions || []);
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

  const handleCheckout = async (simulate: "none" | "payment_failure") => {
    if (!checkoutBotOk) {
      onToast("Complete the human bot-check before checkout");
      return;
    }
    setCheckoutBusy(true);
    try {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          planId: selectedPlan,
          expectedPriceCents: selectedPlan === "pro" ? 499 : 999,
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

    // 1. Payment failure
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "payment_failure", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("payment_failure", r.status === 402 && d.redirectUrl ? "passed" : "failed", `HTTP ${r.status} · Redirected`);
    }

    // 2. Refund
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refund", txId: `tx_test_${Date.now()}`, botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("refund", r.ok && d.code === "REFUNDED" ? "passed" : "failed", `HTTP ${r.status} · ${d.code}`);
    }

    // 3. Stock mismatch
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "soldout", simulate: "stock_mismatch", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("stock_mismatch", r.status === 409 && d.code === "STOCK_MISMATCH" ? "passed" : "failed", `HTTP ${r.status} · Guarded`);
    }

    // 4. Server crash recovery
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "server_crash", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("server_crash", r.status === 503 && d.code === "SERVER_CRASH_RECOVERED" ? "passed" : "failed", `HTTP ${r.status} · Recovered`);
    }

    // 5. API timeout
    {
      const r = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "pro", simulate: "api_timeout", botCheckPassed: true }),
      });
      const d = await r.json();
      updateTest("api_timeout", r.status === 504 && d.code === "API_TIMEOUT" ? "passed" : "failed", `HTTP ${r.status} · Timeout safe`);
    }

    // 6. Duplicate transaction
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

    // 7. Security attack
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

  return (
    <div className="space-y-12">
      {view !== "dashboard" && (
        <>
          {/* ANGLED CINE DAILY MARQUEE RIBBON */}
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

          {/* CLIENT PREMIUM CHECKOUT + BOT CHECK */}
          <div className="heist-card rounded-[26px] p-6 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
                  Subscription Checkout
                </span>
                <h3 className="font-anton text-3xl tracking-wide text-[#F5F2ED] uppercase">
                  Anushka Premium Plans
                </h3>
              </div>
              <div className="spin-badge">SECURE</div>
            </div>

            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { id: "pro" as const, name: "Anushka Pro", price: "$4.99/mo", desc: "Unlimited Spotify+YT queues, custom accent color, priority AntiNuke." },
                { id: "ultra" as const, name: "Anushka Ultra", price: "$9.99/mo", desc: "Multi-guild encrypted backups, custom bot profile, 24/7 SLA." },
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

            {/* Bot Check Widget for Checkout */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#09090b] px-4 py-3">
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
                  Pay {selectedPlan === "pro" ? "$4.99" : "$9.99"}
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
        /* PRIVATE OWNER DEVELOPER DASHBOARD */
        <div className="heist-card rounded-[26px] p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="heist-eyebrow mb-2 inline-block px-3 py-1 font-medium">
              Owner-Only Access
            </span>
            <h3 className="font-anton flex items-center gap-3 text-3xl tracking-wide text-[#F5F2ED] uppercase">
              <Lock className="h-6 w-6 text-red-500" />
              Developer Dashboard
            </h3>
          </div>

          {token && (
            <LightBeamButton onClick={handleLogout} className="px-4 py-2 text-xs">
              <LogOut className="h-3.5 w-3.5" />
              Lock Console
            </LightBeamButton>
          )}
        </div>

        {!token ? (
          <form onSubmit={handleLogin} className="mx-auto max-w-md space-y-4">
            <p className="text-xs text-stone-400">
              Restricted to your owner account only. All login requests pass through
              honeypot + bot-check verification and rate-limiting.
            </p>

            {/* Hidden Honeypot */}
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

            {/* Login Bot Check */}
            <div className="rounded-xl border border-red-500/25 bg-[#8B0D1A]/10 p-3.5 space-y-2.5">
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
          </form>
        ) : (
          <div className="space-y-8">
            {/* CINE DAILY Spring Pop-In Stat Circles */}
            <div className="flex flex-wrap items-center justify-center gap-6 py-2">
              {[
                { label: "EVENTS", val: events.length, cls: "bg-white text-[#0e0e11]" },
                { label: "FAILED TX", val: events.filter((e) => e.type === "payment_failure").length, cls: "bg-[#d91c24] text-white shadow-[0_12px_34px_rgba(217,28,36,0.45)]" },
                { label: "BLOCKED", val: events.filter((e) => e.type === "security_attack").length, cls: "bg-[#141417] border border-white/20 text-white" },
              ].map((c, idx) => (
                <motion.div
                  key={c.label}
                  initial={{ opacity: 0, scale: 0.7, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: idx * 0.1, type: "spring" }}
                  className={`flex h-28 w-28 flex-col items-center justify-center rounded-full text-center ${c.cls}`}
                >
                  <span className="text-[10px] font-semibold tracking-widest uppercase opacity-75">
                    {c.label}
                  </span>
                  <span className="font-anton text-3xl leading-none mt-1">{c.val}</span>
                </motion.div>
              ))}
            </div>

            {/* 7-Item Resilience Test Checklist (matching uploaded image) */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-oswald text-base font-bold tracking-wider text-[#F5F2ED] uppercase">
                  Website &amp; Billing Resilience Suite
                </h4>
                <LightBeamButton
                  onClick={() => void runAllTests()}
                  disabled={runningAll}
                  className="px-4 py-1.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5" />
                  {runningAll ? "Running Suite…" : "Run All 7 Tests"}
                </LightBeamButton>
              </div>

              <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#09090b]">
                {tests.map((t, idx) => (
                  <div
                    key={t.key}
                    className="flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-xs text-stone-500">0{idx + 1}</span>
                      <span className="font-medium text-[#F5F2ED]">{t.label}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {t.detail && (
                        <span className="font-mono text-[11px] text-stone-400">
                          {t.detail}
                        </span>
                      )}
                      {t.status === "passed" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : t.status === "failed" ? (
                        <XCircle className="h-4 w-4 text-red-400" />
                      ) : t.status === "running" ? (
                        <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-stone-600" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Real-Time Event Feed + Transaction Refunds */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div>
                <h4 className="font-oswald mb-3 text-sm font-bold tracking-wider text-stone-300 uppercase">
                  Real-Time Bot &amp; Payment Alerts
                </h4>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {events.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.06] p-4 text-xs text-stone-500">
                      No events yet. Run the resilience suite or simulate a checkout above.
                    </div>
                  ) : (
                    events.map((evt) => (
                      <div
                        key={evt.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#09090b] p-3 text-xs"
                      >
                        <div className="flex items-start gap-2">
                          <ShieldAlert
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                              evt.severity === "critical" || evt.severity === "error"
                                ? "text-red-400"
                                : evt.severity === "warn"
                                ? "text-amber-400"
                                : "text-emerald-400"
                            }`}
                          />
                          <div>
                            <div className="font-medium text-[#F5F2ED]">{evt.message}</div>
                            <div className="font-mono text-[10px] text-stone-500">
                              {evt.type} · {new Date(evt.timestamp).toLocaleTimeString()}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-oswald mb-3 text-sm font-bold tracking-wider text-stone-300 uppercase">
                  Transactions &amp; Instant Refunds
                </h4>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {transactions.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.06] p-4 text-xs text-stone-500">
                      No transactions recorded yet.
                    </div>
                  ) : (
                    transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#09090b] p-3 text-xs"
                      >
                        <div>
                          <div className="font-mono font-semibold text-[#F5F2ED]">{tx.id}</div>
                          <div className="text-[11px] text-stone-400">
                            ${(tx.amountCents / 100).toFixed(2)} · Status:{" "}
                            <span
                              className={
                                tx.status === "paid"
                                  ? "text-emerald-400"
                                  : tx.status === "refunded"
                                  ? "text-amber-300"
                                  : "text-red-400"
                              }
                            >
                              {tx.status}
                            </span>
                          </div>
                        </div>
                        {tx.status === "paid" && (
                          <button
                            type="button"
                            onClick={() => void handleRefund(tx.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-400/20"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Refund
                          </button>
                        )}
                      </div>
                    ))
                  )}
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
