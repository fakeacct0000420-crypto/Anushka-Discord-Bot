/**
 * api/billing.js
 * Subscription checkout, payment failure redirect & real-time dashboard alerts,
 * refund processing, stock/slot mismatch guard, duplicate transaction idempotency,
 * API timeout guard, server crash recovery, and security attack detection.
 */

const { requireAuth } = require("../lib/jwt");
const {
  checkRateLimit,
  logEvent,
  getEvents,
  recordPurchase,
  counters,
  encryptField,
  setSecurityHeaders,
  idempotencyMap,
  transactions,
} = require("../lib/events");

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const PLANS = {
  pro: { name: "Anushka Pro", priceCents: 499, slotsRemaining: 25 },
  ultra: { name: "Anushka Ultra", priceCents: 999, slotsRemaining: 10 },
  enterprise: { name: "Anushka Enterprise", priceCents: 2499, slotsRemaining: 5 },
  soldout: { name: "Founder Lifetime", priceCents: 2999, slotsRemaining: 0 },
};

const SUSPICIOUS_RE = /(<script|union\s+select|\$where|\$ne|drop\s+table|\.\.\/)/i;

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  if (req.method === "OPTIONS") return res.status(204).set(CORS_HEADERS).end();
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.setHeader(k, v));

  // GET -> Developer-only real-time event stream & transaction ledger
  if (req.method === "GET") {
    let passed = false;
    requireAuth(req, res, () => {
      passed = true;
    });
    if (!passed) return;

    const events = await getEvents();
    return res.status(200).json({
      events,
      transactions: Array.from(transactions.values()).slice(0, 30),
      plans: PLANS,
      counters,
      timestamp: new Date().toISOString(),
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const ip =
    (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim() ||
    "unknown";

  if (!checkRateLimit(ip, 25, 60_000)) {
    await logEvent("security_attack", "critical", "Billing rate limit exceeded", { ip });
    return res.status(429).json({
      ok: false,
      code: "SECURITY_RATE_LIMIT",
      error: "Too many requests. Security shield activated.",
    });
  }

  try {
    const {
      action = "checkout",
      planId = "pro",
      expectedPriceCents,
      idempotencyKey,
      txId,
      guildId = "",
      simulate = "none",
      botCheckPassed = true,
    } = req.body || {};

    // 1. Security attack & bot check guard
    const rawStr = JSON.stringify(req.body || {});
    if (SUSPICIOUS_RE.test(rawStr) || simulate === "security_attack" || !botCheckPassed) {
      await logEvent(
        "security_attack",
        "critical",
        `Blocked suspicious ${action} request from ${ip}`,
        { planId, guildId }
      );
      return res.status(403).json({
        ok: false,
        code: "SECURITY_ATTACK_BLOCKED",
        error: "Security check failed: suspicious payload or bot signature blocked.",
      });
    }

    // 2. Server crash recovery simulation / guard
    if (simulate === "server_crash") {
      throw new Error("Simulated upstream worker crash");
    }

    // 3. API timeout guard
    if (simulate === "api_timeout") {
      await new Promise((r) => setTimeout(r, 150));
      await logEvent(
        "api_timeout",
        "warn",
        `Payment gateway timeout on ${planId} checkout`,
        { planId, guildId }
      );
      return res.status(504).json({
        ok: false,
        code: "API_TIMEOUT",
        error: "Payment gateway timed out. No charge was made — safe to retry.",
      });
    }

    // 4. Refund flow
    if (action === "refund") {
      const targetTxId = txId || `tx_${Date.now()}`;
      const existing = transactions.get(targetTxId);
      if (existing && existing.status === "refunded") {
        return res.status(409).json({
          ok: false,
          code: "DUPLICATE_REFUND",
          error: `Transaction ${targetTxId} was already refunded.`,
        });
      }
      const refundedTx = {
        id: targetTxId,
        planId: existing ? existing.planId : planId,
        amountCents: existing ? existing.amountCents : 499,
        status: "refunded",
        updatedAt: new Date().toISOString(),
      };
      transactions.set(targetTxId, refundedTx);
      await logEvent(
        "refund",
        "info",
        `Refund issued for ${targetTxId} ($${(refundedTx.amountCents / 100).toFixed(2)})`,
        refundedTx
      );
      return res.status(200).json({
        ok: true,
        code: "REFUNDED",
        transaction: refundedTx,
        message: `Refund processed for ${targetTxId}.`,
      });
    }

    // 5. Duplicate transaction (idempotency) check
    if (idempotencyKey && idempotencyMap.has(idempotencyKey)) {
      const prevTx = idempotencyMap.get(idempotencyKey);
      await logEvent(
        "duplicate_transaction",
        "warn",
        `Blocked duplicate transaction for key ${idempotencyKey}`,
        { prevTxId: prevTx.id }
      );
      return res.status(409).json({
        ok: false,
        code: "DUPLICATE_TRANSACTION",
        error: "Duplicate transaction detected. Original order preserved without double-charging.",
        transaction: prevTx,
      });
    }

    // 6. Stock / plan slot & price mismatch check
    const plan = PLANS[planId];
    if (!plan || plan.slotsRemaining <= 0 || simulate === "stock_mismatch") {
      await logEvent(
        "stock_mismatch",
        "warn",
        `Stock/slot mismatch on plan "${planId}"`,
        { planId, expectedPriceCents }
      );
      return res.status(409).json({
        ok: false,
        code: "STOCK_MISMATCH",
        error: "Plan inventory or price changed before checkout. Cart refreshed.",
      });
    }
    if (
      typeof expectedPriceCents === "number" &&
      expectedPriceCents !== plan.priceCents
    ) {
      await logEvent(
        "stock_mismatch",
        "warn",
        `Price mismatch: client sent ${expectedPriceCents}, expected ${plan.priceCents}`,
        { planId }
      );
      return res.status(409).json({
        ok: false,
        code: "STOCK_MISMATCH",
        error: "Plan price mismatch detected. Please refresh and retry.",
      });
    }

    // 7. Payment failure -> real-time alert + redirect URL for client & dashboard
    if (simulate === "payment_failure") {
      const failedId = `tx_fail_${Date.now()}`;
      const failedTx = {
        id: failedId,
        planId,
        amountCents: plan.priceCents,
        status: "failed",
        reason: "Card declined / insufficient funds",
        updatedAt: new Date().toISOString(),
      };
      transactions.set(failedId, failedTx);
      await logEvent(
        "payment_failure",
        "error",
        `Payment failed for ${plan.name} ($${(plan.priceCents / 100).toFixed(2)})`,
        failedTx
      );
      return res.status(402).json({
        ok: false,
        code: "PAYMENT_FAILED",
        error: "Payment failed: card declined. Redirecting to payment recovery…",
        redirectUrl: `/?payment=failed&tx=${failedId}&plan=${planId}`,
        transaction: failedTx,
      });
    }

    // 8. Successful subscription checkout
    const totalPurchased = recordPurchase(planId);
    const newTx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      planId,
      planName: plan.name,
      amountCents: plan.priceCents,
      status: "paid",
      guildId: guildId || "chatter-patter",
      encryptedReceipt: encryptField(`${planId}:${plan.priceCents}:${guildId || "chatter-patter"}`),
      updatedAt: new Date().toISOString(),
    };
    transactions.set(newTx.id, newTx);
    if (idempotencyKey) idempotencyMap.set(idempotencyKey, newTx);

    await logEvent(
      "payment_success",
      "info",
      `Subscription activated: ${plan.name} (${newTx.id}) · Total plans: ${totalPurchased}`,
      newTx
    );

    return res.status(200).json({
      ok: true,
      code: "PAYMENT_SUCCESS",
      transaction: newTx,
      plansPurchased: totalPurchased,
      message: `${plan.name} activated!`,
    });
  } catch (err) {
    await logEvent(
      "server_crash_recovered",
      "critical",
      `Recovered from server error: ${err.message}`,
      { stack: String(err.message) }
    );
    return res.status(503).json({
      ok: false,
      code: "SERVER_CRASH_RECOVERED",
      error: "Server encountered an unexpected error and safely recovered. No charge was applied.",
    });
  }
};
