// Turnierbaum für 16 Spieler direkt auf der Original-Vorlage (scharf, nichts verwischt):
// Kästen, Reiter, Titel, Siegerfeld bleiben aus dem Bild, nur Namen, Plattformen und Ergebnisse werden neu geschrieben.
import { createCanvas } from "@napi-rs/canvas";
import { C, asset, slant, metal, gold, chip, scoreCell, fitSize, wipe, winnerOf } from "./cwstyle.mjs";

const W = 1672, H = 941;
// Kästen in der Vorlage: [x1, y1, x2, y2, textfreie Spalte]
const BOX = {
  r1: [[31, 373, 268, 458, 205], [31, 477, 268, 560, 205], [31, 581, 268, 667, 205], [31, 686, 268, 773, 205],
       [1405, 372, 1647, 460, 1574], [1405, 476, 1647, 562, 1574], [1405, 578, 1647, 666, 1574], [1405, 684, 1647, 769, 1574]],
  r2: [[304, 434, 501, 518, 449], [304, 619, 501, 703, 449], [1171, 434, 1370, 518, 1340], [1171, 619, 1370, 703, 1340]],
  r3: [[529, 526, 696, 610, 685], [976, 526, 1143, 610, 1100]],
  fin: [725, 532, 947, 613, 900],
  p3: [708, 690, 963, 765, 920],
};

function row(x, name, platform, score, X1, X2, cy, rowH, state) {
  const narrow = X2 - X1 < 200, tiny = X2 - X1 < 180, cellW = tiny ? 40 : narrow ? 44 : 52, ch = rowH - 6;
  let nx = X1 + (narrow ? 8 : 12);
  if (name && !tiny) { const w = chip(x, platform, nx, cy, narrow ? 19 : 22); nx += w ? w + (narrow ? 8 : 12) : 0; }
  const label = name ? String(name).toUpperCase() : "–", room = X2 - cellW - 10 - nx;
  x.save(); x.textAlign = "left"; x.textBaseline = "middle";
  fitSize(x, label, '{s}px "Bebas Neue"', 30, room, 18);
  x.beginPath(); x.rect(nx, cy - rowH / 2, room, rowH); x.clip();
  x.fillStyle = !name || state === "lose" ? C.MUTED : C.TEXT; x.fillText(label, nx, cy + 2); x.restore();
  scoreCell(x, X2 - cellW - 2, cy - ch / 2, cellW, ch, score, score == null ? "open" : state, Math.round(ch * 0.8));
}

function box(x, src, b, m, pf) {
  const [x1, y1, x2, y2, col] = b, h = y2 - y1;
  wipe(x, src, col, x1 + 7, y1 + 5, x2 - x1 - 14, h - 10); // alten Inhalt entfernen (Rahmen bleibt)
  const win = winnerOf(m), done = m?.status === "fertig", pens = !!m?.pen;
  const sc = (k) => (done ? `${k === 0 ? m.h : m.a}${pens ? "*" : ""}` : null);
  const st = (n) => (!win ? "open" : win === n ? "win" : "lose");
  const rowH = h * 0.44;
  row(x, m?.home, pf(m?.home), sc(0), x1 + 4, x2 - 4, y1 + h * 0.265, rowH, st(m?.home));
  row(x, m?.away, pf(m?.away), sc(1), x1 + 4, x2 - 4, y1 + h * 0.74, rowH, st(m?.away));
}

/** ms: { r1: [8], r2: [4], r3: [2], fin, p3 } – Spiele (oder null) in Slot-Reihenfolge */
export async function bracket16(t, ms, champ, pf) {
  const src = await asset("cw-orig-bracket16.jpg");
  const c = createCanvas(W, H), x = c.getContext("2d");
  x.drawImage(src, 0, 0, W, H);
  // Cup-Name im Untertitel („UT CUP MONTAG · CW COMMUNITY WORLD · …“)
  wipe(x, src, 478, 482, 229, 180, 28);
  x.save(); x.letterSpacing = "2px"; x.textAlign = "right"; x.textBaseline = "middle";
  fitSize(x, String(t.name).toUpperCase(), "700 {s}px Montserrat", 19, 168, 10);
  x.fillStyle = "#e9f2ff"; x.fillText(String(t.name).toUpperCase(), 655, 243); x.restore();
  // Siegerfeld: nur die Namenszeile
  wipe(x, src, 1006, 668, 372, 334, 54);
  slant(x, champ ? String(champ).toUpperCase() : "STEHT NOCH AUS", W / 2, 399, { font: '{s}px "Bebas Neue"', size: 54, maxW: 320, min: 24, fill: champ ? gold : metal, glow: champ ? "rgba(242,180,60,.85)" : "rgba(63,180,255,.6)", blur: champ ? 26 : 10 });
  ms.r1.forEach((m, i) => box(x, src, BOX.r1[i], m, pf));
  ms.r2.forEach((m, i) => box(x, src, BOX.r2[i], m, pf));
  ms.r3.forEach((m, i) => box(x, src, BOX.r3[i], m, pf));
  box(x, src, BOX.fin, ms.fin, pf);
  box(x, src, BOX.p3, ms.p3, pf);
  return c.toBuffer("image/png");
}
