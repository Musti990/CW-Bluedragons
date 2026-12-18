// Echter Turnier-Ablauf ohne Discord: Anmelden, Auslosen, alle Spiele spielen, Bilder wie im Bot erzeugen.
// Aufruf: node beispielbilder/echter-ablauf-test.mjs 32   (Spielerzahl)
import fs from "node:fs";
import path from "node:path";
import * as T from "../netlify/cup/tournament.mjs";
import { bracketImage } from "../netlify/cup/bracketgfx.mjs";
import { tableImage } from "../netlify/cup/graphics.mjs";
const out = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const n = Number(process.argv[2] || 32);
const t = T.createTournament({ channelId: "test", name: "UT Cup Testlauf", day: "Montag", date: "18.12.", times: { kickoff: Date.now() } });
const pf = {};
for (let i = 1; i <= n; i++) { const name = `Spieler_${String(i).padStart(2, "0")}`; T.register(t, name); pf[name] = ["ps", "xbox", "pc"][i % 3]; }
T.closeAndDraw(t);
for (const c of t.playing || []) T.checkIn(t, c);
T.finishCheckin(t);
let rnd = 7, guard = 0;
const r = () => (rnd = (rnd * 16807) % 2147483647) % 5;
while (["gruppen", "ko"].includes(t.status) && guard++ < 200) {
  for (const m of T.currentMatches(t).filter((m) => m.status !== "fertig")) {
    let h = r(), a = r(); const pen = m.phase === "ko" && h === a ? [5, 4] : null;
    T.adminSet(t, m.id, h, a, pen);
  }
  if (t.status === "gruppen" || t.status === "ko") T.advance(t);
}
console.log("Status:", t.status, "K.-o.-Größe:", t.koSize, "Gruppen:", t.groups.length);
const g = t.groups[0];
const rows = T.standings(t, g.name).map((r) => ({ name: r.id, platform: pf[r.id], sp: r.sp, s: r.s, u: r.u, n: r.n, td: r.t - r.gt, p: r.p, out: t.out.includes(r.id) }));
fs.writeFileSync(path.join(out, `ablauf-${n}-tabelle.png`), await tableImage({ title: "Live-Tabelle", sub: t.name, label: `Gruppe ${g.name}`, info: "K.-o.-Phase: Platz 1 + 2", rows, qualify: 2 }));
fs.writeFileSync(path.join(out, `ablauf-${n}-turnierbaum.png`), await bracketImage(t, pf));
console.log("Sieger:", t.champion);
