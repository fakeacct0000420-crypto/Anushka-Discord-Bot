/**
 * lib/events.js
 * Shared real-time event feed, login & plan-purchase counters,
 * idempotency store, rate-limiter, and AES-256-GCM encrypted audit helpers.
 */

const crypto = require("crypto");
const { getDb } = require("./db");

const MAX_MEM_EVENTS = 60;
const memEvents = [];
const idempotencyMap = new Map();
const transactions = new Map();
const rateLimits = new Map();

const counters = {
  loginCount: 0,
  plansPurchased: 0,
  planBreakdown: { pro: 0, ultra: 0, enterprise: 0 },
};

function _encKey() {
  const hex = process.env.ENCRYPTION_KEY;
  if (hex && hex.length === 64) return Buffer.from(hex, "hex");
  const seed = process.env.JWT_SECRET || process.env.VERCEL_PROJECT_ID || "anushka-high-sec-key";
  return crypto.createHash("sha256").update(seed).digest();
}

function encryptField(plaintext) {
  const key = _encKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  const ct = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

function signHmac(payload) {
  return crypto
    .createHmac("sha256", _encKey())
    .update(typeof payload === "string" ? payload : JSON.stringify(payload))
    .digest("hex");
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
}

function checkRateLimit(ip, limit = 20, windowMs = 60_000) {
  const now = Date.now();
  const entry = rateLimits.get(ip) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  rateLimits.set(ip, entry);
  return entry.count <= limit;
}

function recordLogin() {
  counters.loginCount += 1;
  return counters.loginCount;
}

function recordPurchase(planId) {
  counters.plansPurchased += 1;
  if (planId && typeof counters.planBreakdown[planId] === "number") {
    counters.planBreakdown[planId] += 1;
  }
  return counters.plansPurchased;
}

async function logEvent(type, severity, message, meta = {}) {
  const evt = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    severity,
    message,
    signature: signHmac({ type, message, ts: Date.now() }).slice(0, 16),
    encryptedMeta: encryptField(JSON.stringify(meta)),
    timestamp: new Date().toISOString(),
  };

  memEvents.unshift(evt);
  if (memEvents.length > MAX_MEM_EVENTS) memEvents.length = MAX_MEM_EVENTS;

  if (process.env.MONGO_URI || process.env.DATABASE_URL) {
    try {
      const db = await getDb();
      await db.collection("dev_events").insertOne({ ...evt });
    } catch {
      // non-fatal fallback
    }
  }
  return evt;
}

async function getEvents() {
  if (process.env.MONGO_URI || process.env.DATABASE_URL) {
    try {
      const db = await getDb();
      const docs = await db
        .collection("dev_events")
        .find({})
        .sort({ timestamp: -1 })
        .limit(40)
        .toArray();
      if (docs.length > 0) return docs;
    } catch {
      // fallback
    }
  }
  return memEvents;
}

module.exports = {
  checkRateLimit,
  logEvent,
  getEvents,
  recordLogin,
  recordPurchase,
  counters,
  encryptField,
  signHmac,
  setSecurityHeaders,
  idempotencyMap,
  transactions,
};
