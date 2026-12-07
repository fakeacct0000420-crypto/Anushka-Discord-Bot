/**
 * server.cjs
 * Production web + API server for hosting the Anushka Dashboard on Render.
 * Serves the Vite SPA build from ./dist and mounts every Vercel-style
 * handler in ./api/*.js without requiring extra framework dependencies.
 */
const fs = require("fs");
const http = require("http");
const path = require("path");
const { URL } = require("url");

try {
  require("dotenv").config();
} catch {
  // Optional in cloud environments where env vars are injected directly
}

const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.join(__dirname, "dist");
const API_DIR = path.join(__dirname, "api");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const apiRoutes = {};
if (fs.existsSync(API_DIR)) {
  for (const file of fs.readdirSync(API_DIR)) {
    if (file.endsWith(".js")) {
      const routeName = file.slice(0, -3);
      apiRoutes[`/api/${routeName}`] = require(path.join(API_DIR, file));
    }
  }
}

function decorateResponse(res) {
  res.status = function status(code) {
    res.statusCode = code;
    return res;
  };
  res.set = function set(field, value) {
    if (typeof field === "object" && field !== null) {
      for (const [k, v] of Object.entries(field)) {
        res.setHeader(k, v);
      }
    } else if (field) {
      res.setHeader(field, value);
    }
    return res;
  };
  res.json = function json(payload) {
    if (!res.headersSent) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(JSON.stringify(payload));
    return res;
  };
  res.send = function send(payload) {
    if (typeof payload === "object" && !Buffer.isBuffer(payload)) {
      return res.json(payload);
    }
    res.end(payload);
    return res;
  };
  res.redirect = function redirect(statusOrUrl, maybeUrl) {
    const code = typeof statusOrUrl === "number" ? statusOrUrl : 302;
    const target = typeof statusOrUrl === "number" ? maybeUrl : statusOrUrl;
    res.statusCode = code;
    res.setHeader("Location", target || "/");
    res.end();
    return res;
  };
  return res;
}

function readBody(req) {
  return new Promise((resolve) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      return resolve({});
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        const params = new URLSearchParams(raw);
        const obj = {};
        for (const [k, v] of params.entries()) obj[k] = v;
        resolve(obj);
      }
    });
    req.on("error", () => resolve({}));
  });
}

function serveStaticFile(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  decorateResponse(res);
  const parsed = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = parsed.pathname;

  if (pathname === "/healthz" || pathname === "/health") {
    return res.status(200).json({ ok: true, service: "anushka-discord-bot-web" });
  }

  const handler = apiRoutes[pathname];
  if (handler) {
    req.query = Object.fromEntries(parsed.searchParams.entries());
    req.body = await readBody(req);
    try {
      await handler(req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || "Internal Server Error" });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
    return;
  }

  // Static files from dist/ with SPA fallback to dist/index.html
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const candidate = path.join(DIST_DIR, safePath === "/" ? "index.html" : safePath);
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return serveStaticFile(candidate, res);
  }

  const indexFile = path.join(DIST_DIR, "index.html");
  if (fs.existsSync(indexFile)) {
    return serveStaticFile(indexFile, res);
  }

  res.status(404).send("Frontend build (dist/index.html) not found. Run npm run build first.");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Anushka web & API server listening on port ${PORT}`);
});

if (process.env.RENDER || process.env.BOT_API_URL) {
  const botTarget = (process.env.BOT_API_URL || "https://anushka-discord-bot-zk5j.onrender.com").replace(/\/+$/, "");
  const selfTarget = (process.env.RENDER_EXTERNAL_URL || "https://anushka-discord-bot-web.onrender.com").replace(/\/+$/, "");
  const keepaliveTimer = setInterval(async () => {
    for (const url of [`${botTarget}/health`, `${selfTarget}/healthz`]) {
      try {
        await fetch(url, { method: "GET", signal: AbortSignal.timeout(8000) });
      } catch {
        // Ignore transient network errors; next tick retries in 4 minutes
      }
    }
  }, 4 * 60 * 1000);
  keepaliveTimer.unref();
}
