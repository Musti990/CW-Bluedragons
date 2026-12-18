// Pro-Clubs-Spielplan: alle 5 Minuten – täglicher Spielplan für morgen (ab 17:00 Uhr) und Abos (alle 15 Min.).
// Macht nichts, solange VPG_AUTOMATION_ALLOWED und PROLEAGUE_AUTOMATION_ALLOWED beide aus sind.
import { tick } from "../proclubs/service.mjs";

export default async () => {
  try { await tick(); } catch (e) { console.error("[proclubs] Zeitplan:", e?.message || e); }
};

export const config = { schedule: "*/5 * * * *" };
