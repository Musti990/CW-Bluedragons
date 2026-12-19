// =========================================================
// Netlify-Ersatz für den eigenen Server (Contabo / Coolify).
// - /.netlify/functions/<name>  -> netlify/functions/<name>.js|.mjs (wie bei Netlify)
// - Funktionen mit "export const config = { path }" bekommen ihren eigenen Pfad
// - Zeitpläne aus netlify.toml und "config.schedule" laufen hier im Server
// - public/ wird als Website ausgeliefert
// Der Bot-Code selbst bleibt unverändert. Speicher: contabo/blobs (Dateien in BLOBS_DIR).
// Start: node contabo/server.mjs   (im Hauptordner des Repos)
// =========================================================
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const PORT = Number(process.env.PORT) || 3000;
const FN_DIR = path.join(ROOT, "netlify", "functions");
const PUBLIC_DIR = path.join(ROOT, "public");
const require = createRequire(path.join(ROOT, "package.json"));

// Netlify setzt URL automatisch – hier aus SITE_URL bzw. lokal
process.env.URL ||= process.env.SITE_URL || `http://localhost:${PORT}`;
process.env.SITE_URL ||= process.env.URL;
process.env.BLOBS_DIR ||= "/data/blobs";

// ---------- Funktionen laden ----------
const functions = new Map(); // name -> { kind: "v1"|"v2", handler, config }
const routes = new Map(); // eigener Pfad -> name
for (const file of fs.readdirSync(FN_DIR)) {
  const full = path.join(FN_DIR, file);
  if (!fs.statSync(full).isFile()) continue;
  const m = file.match(/^(.+)\.(c?js|mjs)$/);
  if (!m) continue;
  const name = m[1];
  try {
    const mod = file.endsWith(".mjs") ? await import(pathToFileURL(full).href) : require(full);
    if (typeof mod.default === "function" && !mod.handler) {
      functions.set(name, { kind: "v2", handler: mod.default, config: mod.config ?? {} });
      const p = mod.config?.path;
      for (const r of Array.isArray(p) ? p : p ? [p] : []) routes.set(r, name);
    } else {
      const handler = mod.handler ?? mod.default?.handler;
      if (typeof handler === "function") functions.set(name, { kind: "v1", handler, config: {} });
    }
  } catch (e) {
    console.error(`❌ Funktion ${name} lässt sich nicht laden:`, e);
  }
}
console.log(`✔ ${functions.size} Funktionen geladen: ${[...functions.keys()].join(", ")}`);
if (routes.size) console.log(`✔ Eigene Pfade: ${[...routes.keys()].join(", ")}`);

// ---------- Aufruf (v1 = exports.handler, v2 = export default) ----------
const TEXT = /json|text|xml|form-urlencoded|javascript/i;
const pending = new Set(); // Hintergrund-Arbeiten (context.waitUntil)

function makeContext(name) {
  return {
    functionName: name,
    callbackWaitsForEmptyEventLoop: false,
    waitUntil(p) {
      const tracked = Promise.resolve(p).catch((e) => console.error(`[${name}] Hintergrund-Fehler:`, e));
      pending.add(tracked);
      tracked.finally(() => pending.delete(tracked));
    },
    params: {},
    geo: {},
    site: { url: process.env.URL, id: "contabo", name: "contabo" },
    deploy: { context: "production", id: "contabo" },
    account: {},
    requestId: Math.random().toString(36).slice(2),
  };
}

async function invoke(name, { method, url, headers, body, ip }) {
  const fn = functions.get(name);
  if (!fn) return { status: 404, headers: { "content-type": "text/plain" }, body: Buffer.from("Function not found") };
  const ctx = makeContext(name);
  if (fn.kind === "v2") {
    const req = new Request(url, { method, headers, body: ["GET", "HEAD"].includes(method) || !body?.length ? undefined : body });
    ctx.ip = ip;
    const res = await fn.handler(req, ctx);
    if (!res) return { status: 204, headers: {}, body: Buffer.alloc(0) };
    const out = {};
    res.headers.forEach((v, k) => (out[k] = v));
    return { status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) };
  }
  const u = new URL(url);
  const isText = !body?.length || TEXT.test(headers["content-type"] || "");
  const event = {
    httpMethod: method,
    path: u.pathname,
    rawUrl: url,
    rawQuery: u.search.slice(1),
    headers,
    multiValueHeaders: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]])),
    queryStringParameters: Object.fromEntries(u.searchParams),
    multiValueQueryStringParameters: [...u.searchParams.keys()].reduce((a, k) => ((a[k] = u.searchParams.getAll(k)), a), {}),
    body: body?.length ? (isText ? body.toString("utf8") : body.toString("base64")) : null,
    isBase64Encoded: Boolean(body?.length) && !isText,
  };
  const r = (await fn.handler(event, ctx)) ?? {};
  const h = { ...(r.headers ?? {}) };
  for (const [k, v] of Object.entries(r.multiValueHeaders ?? {})) h[k] = v;
  const raw = r.body == null ? "" : typeof r.body === "string" ? r.body : JSON.stringify(r.body);
  return { status: r.statusCode ?? 200, headers: h, body: r.isBase64Encoded ? Buffer.from(raw, "base64") : Buffer.from(raw) };
}

// ---------- Website (public/) ----------
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon", ".ttf": "font/ttf", ".woff2": "font/woff2", ".txt": "text/plain" };
function staticFile(pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith("/")) p += "index.html";
  const full = path.normalize(path.join(PUBLIC_DIR, p));
  if (!full.startsWith(PUBLIC_DIR)) return null;
  for (const f of [full, full + ".html"]) {
    try {
      if (fs.statSync(f).isFile()) return f;
    } catch {}
  }
  return null;
}

// ---------- HTTP-Server ----------
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
  const url = `${proto}://${host}${req.url}`;
  const { pathname } = new URL(url);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : v;
  const ip = (headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  headers["x-nf-client-connection-ip"] ||= ip;

  try {
    if (pathname === "/healthz") return void res.writeHead(200, { "content-type": "text/plain" }).end("ok");
    let name = routes.get(pathname);
    const m = pathname.match(/^\/\.netlify\/functions\/([^/]+)/);
    if (!name && m) name = m[1];
    if (name) {
      const out = await invoke(name, { method: req.method, url, headers, body, ip });
      res.writeHead(out.status, out.headers);
      return void res.end(req.method === "HEAD" ? undefined : out.body);
    }
    const file = staticFile(pathname);
    if (file) {
      res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "public, max-age=300" });
      return void fs.createReadStream(file).pipe(res);
    }
    res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
  } catch (e) {
    console.error(`❌ ${req.method} ${pathname}:`, e);
    if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
    res.end("Internal error");
  }
});

// ---------- Zeitpläne ----------
function cronField(field, value, min, max) {
  return field.split(",").some((part) => {
    const [range, stepRaw] = part.split("/");
    const step = stepRaw ? Number(stepRaw) : 1;
    let lo = min, hi = max;
    if (range !== "*") {
      const [a, b] = range.split("-").map(Number);
      lo = a;
      hi = b ?? (stepRaw ? max : a);
    }
    return value >= lo && value <= hi && (value - lo) % step === 0;
  });
}
export function cronMatches(expr, d) {
  const alias = { "@hourly": "0 * * * *", "@daily": "0 0 * * *", "@weekly": "0 0 * * 0", "@monthly": "0 0 1 * *", "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *" };
  const [mi, h, dom, mon, dow] = (alias[expr.trim()] ?? expr).trim().split(/\s+/);
  return cronField(mi, d.getUTCMinutes(), 0, 59) && cronField(h, d.getUTCHours(), 0, 23) && cronField(dom, d.getUTCDate(), 1, 31) && cronField(mon, d.getUTCMonth() + 1, 1, 12) && cronField(dow, d.getUTCDay(), 0, 6);
}

const schedules = new Map();
try {
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  let current = null;
  for (const line of toml.split(/\r?\n/)) {
    const sec = line.match(/^\s*\[functions\.(?:"([^"]+)"|([\w-]+))\]\s*$/);
    if (sec) current = sec[1] ?? sec[2];
    else if (/^\s*\[/.test(line)) current = null;
    const s = line.match(/^\s*schedule\s*=\s*"([^"]+)"/);
    if (current && s) schedules.set(current, s[1]);
  }
} catch {}
for (const [name, fn] of functions) if (fn.config?.schedule) schedules.set(name, fn.config.schedule);
for (const name of [...schedules.keys()]) if (!functions.has(name)) schedules.delete(name);
if (schedules.size) console.log(`✔ Zeitpläne: ${[...schedules].map(([n, s]) => `${n} (${s})`).join(", ")}`);

const running = new Set();
const ranOnce = new Set();
async function runScheduled(name, at) {
  if (running.has(name)) return; // vorheriger Lauf noch nicht fertig
  running.add(name);
  if (!ranOnce.has(name)) {
    ranOnce.add(name);
    console.log(`[zeitplan] ${name} läuft (erster Lauf)`);
  }
  try {
    const out = await invoke(name, {
      method: "POST",
      url: `${process.env.URL}/.netlify/functions/${name}`,
      headers: { "content-type": "application/json", "user-agent": "Netlify Clockwork", ...(process.env.CRON_SECRET ? { "x-worker-secret": process.env.CRON_SECRET } : {}) },
      body: Buffer.from(JSON.stringify({ next_run: new Date(at.getTime() + 60_000).toISOString() })),
    });
    if (out.status >= 400) console.warn(`[zeitplan] ${name}: Status ${out.status}`);
  } catch (e) {
    console.error(`[zeitplan] ${name}:`, e);
  } finally {
    running.delete(name);
  }
}
// Sicherung gegen doppelte Posts: Zeitpläne laufen nur, wenn Discord wirklich hierher schickt
// (Interactions Endpoint URL im Developer Portal zeigt auf SITE_URL). Abschalten: SCHEDULES_ALWAYS=1
let active = null;
let checkedAt = 0;
async function schedulesActive() {
  if (process.env.SCHEDULES_ALWAYS === "1") return true;
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) return false;
  if (Date.now() - checkedAt < 5 * 60_000 && active !== null) return active;
  try {
    const r = await fetch("https://discord.com/api/v10/applications/@me", { headers: { authorization: `Bot ${token}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Status ${r.status}`);
    const app = await r.json();
    const endpoint = app.interactions_endpoint_url || "";
    const now = Boolean(endpoint) && new URL(endpoint).host === new URL(process.env.URL).host;
    if (now !== active) {
      console.log(now ? "✔ Discord schickt an diesen Server – Zeitpläne laufen" : `⏸  Zeitpläne pausiert: Discord schickt noch an ${endpoint ? new URL(endpoint).host : "(keine Adresse)"}`);
    }
    active = now;
    checkedAt = Date.now();
  } catch (e) {
    console.warn("[zeitplan] Discord-Prüfung fehlgeschlagen:", e.message);
    if (active === null) return false;
  }
  return active;
}

async function tick() {
  const now = new Date();
  now.setUTCSeconds(0, 0);
  if (!(await schedulesActive())) return;
  for (const [name, expr] of schedules) if (cronMatches(expr, now)) void runScheduled(name, now);
}

if (process.env.NO_LISTEN !== "1") {
  server.listen(PORT, () => {
    console.log(`✔ Bot-Server läuft auf Port ${PORT} – öffentliche Adresse: ${process.env.URL}`);
    // zur vollen Minute starten, dann jede Minute
    void schedulesActive();
    setTimeout(() => {
      void tick();
      setInterval(() => void tick(), 60_000);
    }, 60_000 - (Date.now() % 60_000) + 500);
  });
}

// Sauber beenden (Coolify-Neustart): laufende Hintergrund-Arbeiten kurz abwarten
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, async () => {
    server.close();
    await Promise.race([Promise.allSettled([...pending]), new Promise((r) => setTimeout(r, 8000))]);
    process.exit(0);
  });
}
