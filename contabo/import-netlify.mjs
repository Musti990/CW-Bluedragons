// =========================================================
// Daten von Netlify Blobs auf den eigenen Server holen.
// Läuft automatisch beim ERSTEN Start (wenn NETLIFY_SITE_ID + NETLIFY_BLOBS_TOKEN gesetzt sind).
// Von Hand (z. B. direkt vor dem Umschalten, holt alles neu und überschreibt):
//   node contabo/import-netlify.mjs --force
// =========================================================
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const DIR = process.env.BLOBS_DIR || "/data/blobs";
const MARKER = path.join(DIR, ".imported-from-netlify");
const force = process.argv.includes("--force");
const siteID = process.env.NETLIFY_SITE_ID?.trim();
const token = process.env.NETLIFY_BLOBS_TOKEN?.trim();

if (!siteID || !token) {
  console.log("ℹ️  Kein Netlify-Import (NETLIFY_SITE_ID / NETLIFY_BLOBS_TOKEN nicht gesetzt).");
  process.exit(0);
}
if (fs.existsSync(MARKER) && !force) {
  console.log("ℹ️  Netlify-Daten wurden schon importiert (neu holen: node contabo/import-netlify.mjs --force).");
  process.exit(0);
}

let real;
try {
  real = require("netlify-blobs-real");
} catch {
  console.error("❌ Original-Paket @netlify/blobs fehlt (netlify-blobs-real) – Import nicht möglich.");
  process.exit(1);
}
const local = require("@netlify/blobs");

const { stores } = await real.listStores({ siteID, token });
console.log(`▶ Netlify-Import: ${stores.length} Speicher gefunden (${stores.join(", ")})`);
let total = 0;
for (const name of stores) {
  const remote = real.getStore({ name, siteID, token, consistency: "strong" });
  const target = local.getStore(name);
  let count = 0;
  for await (const page of remote.list({ paginate: true })) {
    for (const { key } of page.blobs) {
      const entry = await remote.getWithMetadata(key, { type: "arrayBuffer" });
      if (!entry) continue;
      const meta = entry.metadata && Object.keys(entry.metadata).length ? { metadata: entry.metadata } : {};
      await target.set(key, Buffer.from(entry.data), meta);
      count++;
    }
  }
  console.log(`  ✔ ${name}: ${count} Einträge`);
  total += count;
}
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(MARKER, new Date().toISOString());
console.log(`✔ Netlify-Import fertig: ${total} Einträge`);
