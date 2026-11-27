// =========================================================
// Ersatz für "@netlify/blobs" auf dem eigenen Server (Contabo/Coolify).
// Speichert jeden Eintrag als Datei: $BLOBS_DIR/<store>/<key>
// Gleiche Befehle wie bei Netlify: get, getWithMetadata, set, setJSON, delete, list
// (inkl. onlyIfMatch / onlyIfNew – wichtig für gleichzeitige Klicks).
// =========================================================
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = () => process.env.BLOBS_DIR || "/data/blobs";
const enc = (s) => encodeURIComponent(s).replace(/\./g, "%2E").replace(/\*/g, "%2A");
const dec = (s) => decodeURIComponent(s);
const etagOf = (buf) => `"${crypto.createHash("sha1").update(buf).digest("hex")}"`;

function toBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (typeof value === "string") return Buffer.from(value);
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return Buffer.from(String(value));
}

function convert(buf, type) {
  if (type === "json") return JSON.parse(buf.toString("utf8"));
  if (type === "arrayBuffer") return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  if (type === "blob") return new Blob([buf]);
  if (type === "stream") return new Blob([buf]).stream();
  return buf.toString("utf8"); // Standard: Text (wie Netlify)
}

class Store {
  constructor(name) {
    if (!name || typeof name !== "string") throw new Error("Store braucht einen Namen");
    this.name = name;
    this.dir = path.join(root(), enc(name));
  }
  file(key) {
    return path.join(this.dir, enc(String(key)));
  }
  metaFile(key) {
    return path.join(this.dir, ".meta", enc(String(key)) + ".json");
  }
  readRaw(key) {
    try {
      return fs.readFileSync(this.file(key));
    } catch {
      return null;
    }
  }
  readMeta(key) {
    try {
      return JSON.parse(fs.readFileSync(this.metaFile(key), "utf8"));
    } catch {
      return {};
    }
  }
  async get(key, opts = {}) {
    const buf = this.readRaw(key);
    return buf === null ? null : convert(buf, opts.type);
  }
  async getMetadata(key) {
    const buf = this.readRaw(key);
    return buf === null ? null : { etag: etagOf(buf), metadata: this.readMeta(key) };
  }
  async getWithMetadata(key, opts = {}) {
    const buf = this.readRaw(key);
    if (buf === null) return null;
    return { data: convert(buf, opts.type), etag: etagOf(buf), metadata: this.readMeta(key) };
  }
  // Alles synchron -> in einem Node-Prozess kann sich niemand dazwischendrängen
  async set(key, value, opts = {}) {
    const buf = toBuffer(value);
    const current = this.readRaw(key);
    if (opts.onlyIfNew && current !== null) return { modified: false };
    if (opts.onlyIfMatch && (current === null || etagOf(current) !== opts.onlyIfMatch)) return { modified: false };
    fs.mkdirSync(this.dir, { recursive: true });
    const target = this.file(key);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, target);
    if (opts.metadata) {
      fs.mkdirSync(path.dirname(this.metaFile(key)), { recursive: true });
      fs.writeFileSync(this.metaFile(key), JSON.stringify(opts.metadata));
    }
    return { modified: true, etag: etagOf(buf) };
  }
  async setJSON(key, value, opts = {}) {
    return this.set(key, JSON.stringify(value), opts);
  }
  async delete(key) {
    fs.rmSync(this.file(key), { force: true });
    fs.rmSync(this.metaFile(key), { force: true });
  }
  async list(opts = {}) {
    let names = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => !n.startsWith(".") && !n.endsWith(".tmp"));
    } catch {
      // Store gibt es noch nicht
    }
    const prefix = opts.prefix || "";
    const blobs = [];
    for (const n of names) {
      const key = dec(n);
      if (!key.startsWith(prefix)) continue;
      const buf = this.readRaw(key);
      if (buf !== null) blobs.push({ key, etag: etagOf(buf) });
    }
    blobs.sort((a, b) => (a.key < b.key ? -1 : 1));
    const result = { blobs, directories: [] };
    if (opts.paginate) {
      return (async function* () {
        yield result;
      })();
    }
    return result;
  }
}

function getStore(input) {
  const name = typeof input === "string" ? input : input?.name;
  return new Store(name);
}
const getDeployStore = (input) => getStore(`deploy:${typeof input === "string" ? input : input?.name || "default"}`);
async function listStores() {
  try {
    return { stores: fs.readdirSync(root()).filter((n) => !n.startsWith(".")).map(dec) };
  } catch {
    return { stores: [] };
  }
}
const connectLambda = () => {};

module.exports = { getStore, getDeployStore, listStores, connectLambda };
