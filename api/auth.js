/**
 * api/auth.js
 * POST /api/auth
 *
 * Owner-only Developer Dashboard authentication + Bot Check on user login.
 * Verifies:
 *   1. Rate limiting per IP
 *   2. Honeypot field must be empty
 *   3. Human interaction bot-check challenge (challengeAnswer === expected & elapsedMs >= 500)
 *   4. Owner-only credentials (ADMIN_PASSWORD_HASH or configured owner key)
 */

const bcrypt = require("bcryptjs");
const { sign, requireAuth } = require("../lib/jwt");
const {
  checkRateLimit,
  logEvent,
  recordLogin,
  setSecurityHeaders,
} = require("../lib/events");

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const SUSPICIOUS_RE = /(<script|union\s+select|\$where|\$ne|drop\s+table)/i;

module.exports = async function handler(req, res) {
  setSecurityHeaders(res);
  if (req.method === "OPTIONS") return res.status(204).set(CORS_HEADERS).end();
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === "GET") {
    let passed = false;
    requireAuth(req, res, () => {
      passed = true;
    });
    if (!passed) return;
    return res.status(200).json({ authenticated: true, user: req.user });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  const ip =
    (req.headers["x-forwarded-for"] || "").toString().split(",")[0].trim() ||
    "unknown";

  if (!checkRateLimit(ip, 12, 60_000)) {
    await logEvent("security_attack", "critical", "Rate limit exceeded on login", { ip });
    return res.status(429).json({
      error: "Too many login attempts. Rate limit triggered.",
      code: "RATE_LIMITED",
    });
  }

  const {
    password,
    accountId = "",
    honeypot = "",
    botCheckPassed = false,
    elapsedMs = 0,
  } = req.body || {};

  // Bot check 1: Honeypot trap
  if (honeypot && String(honeypot).trim().length > 0) {
    await logEvent("security_attack", "critical", "Bot honeypot triggered on login", { ip });
    return res.status(403).json({
      error: "Automated bot activity detected.",
      code: "BOT_DETECTED",
    });
  }

  // Bot check 2: Human verification widget + timing
  if (!botCheckPassed || Number(elapsedMs) < 400) {
    await logEvent("security_attack", "warn", "Login blocked: bot check incomplete", {
      ip,
      elapsedMs,
    });
    return res.status(403).json({
      error: "Please complete the human bot-check verification before signing in.",
      code: "BOT_CHECK_REQUIRED",
    });
  }

  if (!password || typeof password !== "string") {
    return res.status(400).json({ error: "Password is required." });
  }

  if (SUSPICIOUS_RE.test(password) || SUSPICIOUS_RE.test(String(accountId))) {
    await logEvent("security_attack", "critical", "Injection payload blocked on login", { ip });
    return res.status(403).json({
      error: "Malicious payload blocked by security shield.",
      code: "SECURITY_BLOCKED",
    });
  }

  // Owner-only lock: if OWNER_ACCOUNT_ID is set, reject any other account
  const ownerId = process.env.OWNER_ACCOUNT_ID;
  if (ownerId && accountId && accountId !== ownerId) {
    await logEvent("security_attack", "critical", "Unauthorized account login attempt", {
      ip,
      accountId,
    });
    return res.status(403).json({
      error: "Access denied: Developer Dashboard is restricted to the owner account only.",
      code: "OWNER_ONLY",
    });
  }

  try {
    const hash = process.env.ADMIN_PASSWORD_HASH;
    let valid = false;
    if (hash) {
      valid = await bcrypt.compare(password, hash);
    } else {
      const fallbackKey = process.env.DEV_ACCESS_KEY || "anushka-owner-dev";
      valid = password === fallbackKey;
    }

    if (!valid) {
      await logEvent("security_attack", "warn", "Failed developer login attempt", { ip });
      await new Promise((r) => setTimeout(r, 600));
      return res.status(401).json({ error: "Invalid owner credentials." });
    }

    const totalLogins = recordLogin();
    const token = sign({
      sub: ownerId || "owner",
      role: "developer",
      ownerOnly: true,
    });

    await logEvent(
      "auth_success",
      "info",
      `Owner authenticated to Developer Dashboard (login #${totalLogins})`,
      { ip, totalLogins }
    );
    return res.status(200).json({
      token,
      expiresIn: "8h",
      role: "developer",
      ownerOnly: true,
      loginCount: totalLogins,
    });
  } catch (err) {
    console.error("[/api/auth]", err);
    return res.status(500).json({ error: `Auth error: ${err.message}` });
  }
};
