/**
 * lib/pg_mongo.js
 * MongoDB-compatible JSONB collection adapter backed by Render PostgreSQL.
 * Shares the exact same `anushka_docs` table as the Python bot (`utils/pg_mongo.py`)
 * when DATABASE_URL is configured on Render.
 */
const crypto = require("crypto");
const { Pool } = require("pg");

let _pool = null;
let _schemaReady = false;

function getPool(dsn) {
  if (!_pool) {
    const isExternal = dsn.includes(".render.com") || dsn.includes("sslmode=require");
    const cleanDsn = dsn.replace(/\?sslmode=[^&]+/, "").replace(/&sslmode=[^&]+/, "");
    _pool = new Pool({
      connectionString: cleanDsn,
      ssl: isExternal ? { rejectUnauthorized: false } : false,
      max: 5,
    });
  }
  return _pool;
}

async function ensureSchema(pool) {
  if (_schemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS anushka_docs (
      col TEXT NOT NULL,
      doc_id TEXT NOT NULL,
      data JSONB NOT NULL,
      PRIMARY KEY (col, doc_id)
    );
    CREATE INDEX IF NOT EXISTS idx_anushka_docs_col ON anushka_docs (col);
  `);
  _schemaReady = true;
}

function getNested(doc, path) {
  const parts = path.split(".");
  let cur = doc;
  for (let i = 0; i < parts.length; i++) {
    if (Array.isArray(cur)) {
      const rest = parts.slice(i).join(".");
      return cur.filter((x) => x && typeof x === "object").map((x) => getNested(x, rest));
    }
    if (cur && typeof cur === "object") {
      cur = cur[parts[i]];
    } else {
      return undefined;
    }
  }
  return cur;
}

function matchValue(actual, cond) {
  if (cond && typeof cond === "object" && !Array.isArray(cond)) {
    const keys = Object.keys(cond);
    if (keys.some((k) => k.startsWith("$"))) {
      for (const [op, exp] of Object.entries(cond)) {
        if (op === "$ne" && actual === exp) return false;
        if (op === "$gt" && !(actual != null && actual > exp)) return false;
        if (op === "$gte" && !(actual != null && actual >= exp)) return false;
        if (op === "$lt" && !(actual != null && actual < exp)) return false;
        if (op === "$lte" && !(actual != null && actual <= exp)) return false;
        if (op === "$in" && (!Array.isArray(exp) || !exp.includes(actual))) return false;
      }
      return true;
    }
  }
  if (Array.isArray(actual)) return actual.includes(cond);
  return actual === cond;
}

function matches(doc, flt) {
  if (!flt) return true;
  for (const [k, v] of Object.entries(flt)) {
    const actual = k.includes(".") ? getNested(doc, k) : doc[k];
    if (!matchValue(actual, v)) return false;
  }
  return true;
}

function applyUpdate(doc, update, isInsert) {
  const next = JSON.parse(JSON.stringify(doc));
  for (const [op, fields] of Object.entries(update || {})) {
    if (op === "$set") {
      for (const [k, v] of Object.entries(fields)) next[k] = v;
    } else if (op === "$setOnInsert" && isInsert) {
      for (const [k, v] of Object.entries(fields)) {
        if (next[k] === undefined) next[k] = v;
      }
    } else if (op === "$inc") {
      for (const [k, v] of Object.entries(fields)) next[k] = (next[k] || 0) + v;
    } else if (op === "$push") {
      for (const [k, v] of Object.entries(fields)) {
        if (!Array.isArray(next[k])) next[k] = [];
        next[k].push(v);
      }
    }
  }
  return next;
}

function createPgMongoDb(dsn) {
  const pool = getPool(dsn);

  async function loadCol(colName) {
    await ensureSchema(pool);
    const { rows } = await pool.query("SELECT data FROM anushka_docs WHERE col = $1", [colName]);
    return rows.map((r) => r.data);
  }

  async function saveDoc(colName, doc) {
    await ensureSchema(pool);
    const id = String(doc._id);
    await pool.query(
      `INSERT INTO anushka_docs (col, doc_id, data)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (col, doc_id) DO UPDATE SET data = EXCLUDED.data`,
      [colName, id, JSON.stringify(doc)]
    );
  }

  return {
    async command(cmd) {
      await ensureSchema(pool);
      if (cmd && cmd.ping) {
        await pool.query("SELECT 1");
      }
      return { ok: 1 };
    },

    collection(colName) {
      return {
        find(flt = {}) {
          let sortSpec = null;
          let limitVal = null;
          const cursor = {
            sort(spec) {
              sortSpec = spec;
              return cursor;
            },
            limit(n) {
              limitVal = n;
              return cursor;
            },
            async toArray() {
              const all = await loadCol(colName);
              let out = all.filter((d) => matches(d, flt));
              if (sortSpec) {
                const entries = Object.entries(sortSpec);
                out.sort((a, b) => {
                  for (const [k, dir] of entries) {
                    if (a[k] === b[k]) continue;
                    if (a[k] == null) return 1;
                    if (b[k] == null) return -1;
                    return (a[k] > b[k] ? 1 : -1) * (dir < 0 ? -1 : 1);
                  }
                  return 0;
                });
              }
              if (limitVal != null) out = out.slice(0, limitVal);
              return out;
            },
          };
          return cursor;
        },

        async findOne(flt = {}) {
          const all = await loadCol(colName);
          return all.find((d) => matches(d, flt)) || null;
        },

        async insertOne(doc) {
          const copy = { ...doc, _id: String(doc._id || crypto.randomBytes(12).toString("hex")) };
          await saveDoc(colName, copy);
          return { insertedId: copy._id };
        },

        async updateOne(flt, update, opts = {}) {
          const all = await loadCol(colName);
          const found = all.find((d) => matches(d, flt));
          if (found) {
            await saveDoc(colName, applyUpdate(found, update, false));
            return { matchedCount: 1, modifiedCount: 1 };
          }
          if (!opts.upsert) return { matchedCount: 0, modifiedCount: 0 };
          const seed = {};
          for (const [k, v] of Object.entries(flt || {})) {
            if (!k.startsWith("$") && (typeof v !== "object" || v === null)) seed[k] = v;
          }
          seed._id = String(seed._id || crypto.randomBytes(12).toString("hex"));
          const created = applyUpdate(seed, update, true);
          await saveDoc(colName, created);
          return { matchedCount: 0, modifiedCount: 0, upsertedId: created._id };
        },

        async deleteOne(flt) {
          const all = await loadCol(colName);
          const found = all.find((d) => matches(d, flt));
          if (!found) return { deletedCount: 0 };
          await ensureSchema(pool);
          const r = await pool.query("DELETE FROM anushka_docs WHERE col = $1 AND doc_id = $2", [
            colName,
            String(found._id),
          ]);
          return { deletedCount: r.rowCount };
        },

        async countDocuments(flt = {}) {
          const all = await loadCol(colName);
          if (!flt || Object.keys(flt).length === 0) return all.length;
          return all.filter((d) => matches(d, flt)).length;
        },

        aggregate(pipeline = []) {
          return {
            async toArray() {
              const all = await loadCol(colName);
              const hasGroup = pipeline.some((s) => s.$group);
              if (!hasGroup) return all;
              let totalStrikes = 0;
              let totalWarnings = 0;
              for (const d of all) {
                totalStrikes += Number(d.strikes || 0);
                totalWarnings += Array.isArray(d.history) ? d.history.length : 0;
              }
              return [
                {
                  _id: null,
                  totalStrikes,
                  totalWarnings,
                  activeUsers: all.length,
                },
              ];
            },
          };
        },
      };
    },
  };
}

module.exports = { createPgMongoDb };
