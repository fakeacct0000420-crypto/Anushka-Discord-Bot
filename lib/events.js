/**
 * lib/events.js
 * Shared real-time event feed, idempotency store, and rate-limiter
 * for payment failures, refunds, stock mismatches, timeouts, crash recovery,
 * and security/bot checks. Persists to MongoDB when MONGO_URI is configured.
 */

const { getDb } = require("./db");

const MAX_MEM_EVENTS = 60;
const memEvents = [];
const idempotencyMap = new Map();
const transactions = new Map();
const rateLimits = new Map();

function checkRateLimit(ip, limit = 15, windowMs = 60_000) {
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

async function logEvent(type, severity, message, meta = {}) {
  const evt = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    severity, // "info" | "warn" | "error" | "critical"
    message,
    meta,
    timestamp: new Date().toISOString(),
  };

  memEvents.unshift(evt);
  if (memEvents.length > MAX_MEM_EVENTS) memEvents.length = MAX_MEM_EVENTS;

  if (process.env.MONGO_URI) {
    try {
      const db = await getDb();
      await db.collection("dev_events").insertOne({ ...evt });
    } catch {
      // non-fatal fallback to in-memory log
    }
  }
  return evt;
}

async function getEvents() {
  if (process.env.MONGO_URI) {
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
      // fall back to memEvents
    }
  }
  return memEvents;
}

module.exports = {
  checkRateLimit,
  logEvent,
  getEvents,
  idempotencyMap,
  transactions,
};
