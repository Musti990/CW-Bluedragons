// Spielplan-Grafiken im CW-Stadion-Look (Vorlagen von Musti990): Live-Tabelle, Gruppenphase (Spieltage), K.-o.-Runde.
// Hintergrund = Vorlage im Hochformat; die Mitte wird je nach Inhalt in der Höhe gestreckt, Kopf und Fuß bleiben gleich.
import { createCanvas } from "@napi-rs/canvas";
import { fonts } from "./image.mjs";
import { C, asset, para, slant, metal, glowBox, tab, chip, scoreCell, subLine, wipe, fitSize } from "./cwstyle.mjs";

const W = 1122, SRC_H = 1402, SRC_FOOT = 975; // Vorlage: ab y=975 kommt „Presented by“ + Logo + Podest
const DEFAULT_SUB = "CW Community World · Ultimate Team Cup";

/** Hintergrund zeichnen: Kopf (0..headEnd) und Fuß bleiben, die Mitte wird auf die nötige Höhe gestreckt */
async function plate(file, headEnd, bodyH) {
  const bg = await asset(file);
  const H = headEnd + bodyH + (SRC_H - SRC_FOOT);
  const c = createCanvas(W, H), x = c.getContext("2d");
  x.drawImage(bg, 0, headEnd, W, SRC_FOOT - headEnd, 0, headEnd - 1, W, bodyH + 2);
  x.drawImage(bg, 0, 0, W, headEnd, 0, 0, W, headEnd);
  x.drawImage(bg, 0, SRC_FOOT, W, SRC_H - SRC_FOOT, 0, headEnd + bodyH, W, SRC_H - SRC_FOOT);
  return { c, x, H };
}

/** Großer Titel wie in der Vorlage (schräg, Metall, blaues Leuchten) */
function bigTitle(x, text) {
  slant(x, String(text).toUpperCase(), W / 2, 292, { font: '{s}px "Bebas Neue"', size: 150, maxW: W * 0.82, min: 60, fill: metal, glow: "rgba(30,144,255,.9)", blur: 34 });
}

/** Gruppen-Kopf: Sechseck-Schild mit Streifen links und rechts (Mitte y), darunter optional ein Info-Feld */
function groupHeader(x, text, y, info) {
  const w = 600, h = 84, X = W / 2 - w / 2, Y = y - h / 2, k = 46;
  x.save();
  x.fillStyle = C.CYAN; x.shadowColor = C.BLUE; x.shadowBlur = 10;
  for (let i = 0; i < 3; i++) { para(x, X - 110 + i * 22, y - 9, 26, 18, 9); x.fill(); para(x, X + w + 46 + i * 22, y - 9, 26, 18, 9); x.fill(); }
  x.shadowBlur = 0;
  const shape = () => { x.beginPath(); x.moveTo(X + k, Y); x.lineTo(X + w - k, Y); x.lineTo(X + w, y); x.lineTo(X + w - k, Y + h); x.lineTo(X + k, Y + h); x.lineTo(X, y); x.closePath(); };
  const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, "rgba(18,52,112,.96)"); g.addColorStop(1, "rgba(3,14,40,.96)");
  shape(); x.fillStyle = g; x.fill();
  x.shadowColor = C.BLUE; x.shadowBlur = 22; x.strokeStyle = C.CYAN; x.lineWidth = 3; shape(); x.stroke();
  x.restore();
  slant(x, String(text).toUpperCase(), W / 2, y + 2, { font: '{s}px "Bebas Neue"', size: 70, maxW: w - 120, fill: metal, glow: "rgba(30,144,255,.6)", blur: 10 });
  if (info) {
    x.font = "600 21px Montserrat"; const iw = Math.min(560, x.measureText(info).width + 80), iy = Y + h + 4, kk = 18;
    x.save();
    const pill = () => { x.beginPath(); x.moveTo(W / 2 - iw / 2 + kk, iy); x.lineTo(W / 2 + iw / 2 - kk, iy); x.lineTo(W / 2 + iw / 2, iy + 20); x.lineTo(W / 2 + iw / 2 - kk, iy + 40); x.lineTo(W / 2 - iw / 2 + kk, iy + 40); x.lineTo(W / 2 - iw / 2, iy + 20); x.closePath(); };
    pill(); x.fillStyle = "rgba(3,14,40,.95)"; x.fill(); x.shadowColor = C.BLUE; x.shadowBlur = 12; x.strokeStyle = C.CYAN; x.lineWidth = 2; pill(); x.stroke(); x.restore();
    slant(x, info, W / 2, iy + 21, { font: "600 {s}px Montserrat", size: 21, maxW: iw - 50, fill: "#e6f0ff", skew: 0.12 });
  }
}

/**
 * LIVE-TABELLE (Gruppe oder Liga).
 * rows: [{ name, platform, sp, s, u, n, td, p, out }]
 */
export async function tableImage({ title = "Live-Tabelle", sub, info, label, rows, qualify = 2, maybe = 0 }) {
  fonts();
  if (String(title).toLowerCase() === "live-tabelle" && rows.length >= 2) return tableExact({ sub, info, label, rows, qualify, maybe });
  const RH = 71, FY = 583, FH = 96 + rows.length * RH;
  const isDefault = String(title).toLowerCase() === "live-tabelle"; // Titel steckt schon in der Vorlage
  const { c, x } = await plate(isDefault ? "cw-tpl-table.jpg" : "cw-tpl-portrait.jpg", FY, FH + 8);
  if (!isDefault) bigTitle(x, title);
  subLine(x, sub || DEFAULT_SUB, W / 2, 381, { size: 25, maxW: 640 });
  groupHeader(x, label || "", 470, info);

  glowBox(x, 38, FY, W - 76, FH, { r: 16, fill: "rgba(2,10,30,.9)", stroke: C.CYAN, lw: 3, blur: 24 });
  const cols = [["POS", 62, 140], ["SPIELER", 150, 455], ["SPIELE", 455, 545], ["SIEGE", 545, 645], ["UNENTSCH.", 645, 750], ["NIEDERL.", 750, 853], ["TORDIFF.", 853, 958], ["PUNKTE", 958, 1068]];
  x.save(); x.font = "700 17px Montserrat"; x.fillStyle = C.ICE; x.textAlign = "center"; x.textBaseline = "middle";
  cols.forEach(([n, a, b]) => x.fillText(n, (a + b) / 2, FY + 44)); x.restore();
  x.fillStyle = "rgba(90,160,255,.35)"; x.fillRect(58, FY + 70, W - 116, 1.5);

  rows.forEach((r, i) => {
    const cy = FY + 109 + i * RH, top = cy - RH / 2 + 3;
    const q = !r.out && i < qualify, m = !r.out && !q && i < qualify + maybe;
    x.fillStyle = i % 2 ? "rgba(255,255,255,.025)" : "rgba(80,140,255,.07)"; x.fillRect(58, top, W - 116, RH - 6);
    if (i) { x.fillStyle = "rgba(90,160,255,.22)"; x.fillRect(58, top - 3, W - 116, 1); }
    const col = r.out ? "#6c7690" : "#fff";
    // Platz: schräges Feld links (hell = weiter, gelber Rand = vielleicht weiter)
    scoreCell(x, 64, top + 4, 76, RH - 14, String(i + 1), q ? "win" : m ? "open" : "lose", 46);
    if (m) { x.save(); x.strokeStyle = "#f2c14e"; x.lineWidth = 2.5; para(x, 64, top + 4, 76, RH - 14, (RH - 14) * 0.28); x.stroke(); x.restore(); }
    let nx = 165; const cw = chip(x, r.platform, nx, cy, 28); nx += cw ? cw + 16 : 0;
    slant(x, String(r.name).toUpperCase(), nx, cy + 1, { font: '{s}px "Bebas Neue"', size: 44, maxW: 450 - nx, min: 22, fill: col, align: "left", skew: q ? 0.12 : 0 });
    [r.sp, r.s, r.u, r.n, (r.td > 0 ? "+" : "") + r.td].forEach((v, k) => {
      const [, a, b] = cols[k + 2]; x.save(); x.font = '42px "Bebas Neue"'; x.fillStyle = col; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(v), (a + b) / 2, cy + 2); x.restore();
    });
    scoreCell(x, 966, top + 4, 96, RH - 14, String(r.p), r.out ? "lose" : "win", 46);
  });
  x.fillStyle = "rgba(120,180,255,.18)"; cols.slice(1).forEach(([, a]) => x.fillRect(a, FY + 18, 1, FH - 30));
  return c.toBuffer("image/png");
}

/** Ein Spiel als Zeile: Chip+Name | zwei schräge Ergebnis-Felder | Name+Chip */
function matchRow(x, y, h, m) {
  glowBox(x, 46, y, W - 92, h, { r: 12, fill: "rgba(2,10,30,.88)", stroke: "rgba(90,170,255,.75)", lw: 2, blur: 12 });
  const mid = y + h / 2, done = m.h != null && m.a != null;
  const win = !done ? 0 : m.h > m.a || (m.h === m.a && m.pen && m.pen[0] > m.pen[1]) ? 1 : m.h < m.a || (m.h === m.a && m.pen && m.pen[0] < m.pen[1]) ? 2 : 0;
  const ch = Math.round(h * 0.36), fs = Math.round(h * 0.56);
  let lx = 68; const lw = chip(x, m.hp, lx, mid, ch); lx += lw ? lw + 14 : 0;
  slant(x, String(m.home).toUpperCase(), lx, mid + 1, { font: '{s}px "Bebas Neue"', size: fs, maxW: W / 2 - 100 - lx, min: 18, fill: win === 2 ? C.MUTED : "#fff", align: "left", skew: 0 });
  const rw = m.ap ? chip(x, m.ap, -500, -500, ch) : 0; // nur Breite messen
  let rx = W - 68; if (rw) { chip(x, m.ap, rx - rw, mid, ch); rx -= rw + 14; }
  slant(x, String(m.away).toUpperCase(), rx, mid + 1, { font: '{s}px "Bebas Neue"', size: fs, maxW: rx - W / 2 - 100, min: 18, fill: win === 1 ? C.MUTED : "#fff", align: "right", skew: 0 });
  const pen = done && m.pen, cw = 66, ch2 = pen ? h - 34 : h - 22, cy = pen ? y + 7 : y + 11; // bei Elfmeterschießen Platz für „i.E.“ lassen
  scoreCell(x, W / 2 - cw - 6, cy, cw, ch2, done ? m.h : "", !done ? "open" : win === 2 ? "lose" : "win", Math.round(ch2 * 0.8));
  scoreCell(x, W / 2 + 6, cy, cw, ch2, done ? m.a : "", !done ? "open" : win === 1 ? "lose" : "win", Math.round(ch2 * 0.8));
  if (done && m.pen) { x.save(); x.font = "700 15px Montserrat"; x.fillStyle = C.ICE; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(`${m.pen[0]}:${m.pen[1]} i.E.`, W / 2, y + h - 12); x.restore(); }
}

/** GRUPPENPHASE / LIGAPHASE: alle Spieltage einer Gruppe untereinander */
export async function groupPhaseImage({ title = "Gruppenphase", sub, label, days }) {
  fonts();
  const RH = 70, HEAD = 560;
  const body = days.reduce((a, d) => a + 62 + d.matches.length * (RH + 10) + 12, 0) + 10;
  const { c, x } = await plate("cw-tpl-portrait.jpg", HEAD, body);
  bigTitle(x, title);
  subLine(x, sub || DEFAULT_SUB, W / 2, 381, { size: 25, maxW: 640 });
  groupHeader(x, label || "", 470);
  let y = HEAD + 6;
  for (const d of days) {
    x.save(); x.fillStyle = C.CYAN; x.shadowColor = C.BLUE; x.shadowBlur = 10; x.fillRect(46, y + 24, W / 2 - 200, 2); x.fillRect(W / 2 + 154, y + 24, W / 2 - 200, 2); x.restore();
    tab(x, W / 2, y + 25, `SPIELTAG ${d.round}`, { h: 44, size: 34, minW: 270 });
    y += 62;
    for (const m of d.matches) { matchRow(x, y, RH, m); y += RH + 10; }
    y += 12;
  }
  return c.toBuffer("image/png");
}

/** K.-o.-Runde / Finale / Spiel um Platz 3 */
export async function roundImage({ title, sub, matches, big = false }) {
  fonts();
  const RH = big ? 96 : 74, HEAD = 430;
  const body = matches.length * (RH + 14) + 30;
  const { c, x } = await plate("cw-tpl-portrait.jpg", HEAD, body);
  bigTitle(x, title);
  subLine(x, sub || DEFAULT_SUB, W / 2, 381, { size: 25, maxW: 640 });
  let y = HEAD + 10;
  for (const m of matches) { matchRow(x, y, RH, m); y += RH + 14; }
  return c.toBuffer("image/png");
}

// ================= Live-Tabelle direkt auf der Original-Vorlage (scharf) =================
// Vorlage: Kopf bis y=727 (inkl. Zeile 1), Zeilen je 72 px; Zeile 4 + Fuß ab y=871.
const T_ROW = 72, T_R1 = 655;
const T_NUM = [[502, 458], [595, 556], [697, 654], [801, 757], [905, 860]]; // [Mitte, textfreie Spalte] je Zahlen-Spalte

async function tableExact({ sub, info, label, rows, qualify, maybe }) {
  const orig = await asset("cw-orig-table.jpg");
  const n = rows.length, H = 727 + (n - 2) * T_ROW + (1402 - 871);
  // 1) Grundbild zusammensetzen: mehr als 4 Zeilen → mittlere Zeile scharf wiederholen
  const base = createCanvas(W, H), b = base.getContext("2d");
  b.drawImage(orig, 0, 0, W, 727, 0, 0, W, 727);
  for (let i = 0; i < n - 2; i++) b.drawImage(orig, 0, 727, W, T_ROW, 0, 727 + i * T_ROW, W, T_ROW);
  b.drawImage(orig, 0, 871, W, 1402 - 871, 0, 727 + (n - 2) * T_ROW, W, 1402 - 871);
  const c = createCanvas(W, H), x = c.getContext("2d");
  x.drawImage(base, 0, 0);
  const txt = (t, cx, cy, font, size, maxW, fill, skew = 0) => slant(x, t, cx, cy, { font, size, maxW, fill, skew });
  // 2) Untertitel, Gruppe, Info neu schreiben
  wipe(x, base, 398, 400, 362, 326, 34);
  x.save(); x.letterSpacing = "5px"; x.textAlign = "center"; x.textBaseline = "middle";
  const S = String(sub || DEFAULT_SUB).toUpperCase(); fitSize(x, S, "700 {s}px Montserrat", 30, 320, 12);
  x.fillStyle = "#eef5ff"; x.fillText(S, W / 2, 380); x.restore();
  wipe(x, base, 412, 418, 430, 290, 76);
  txt(String(label || "").toUpperCase(), W / 2, 469, '{s}px "Bebas Neue"', 80, 280, metal, 0.2);
  wipe(x, base, 392, 398, 521, 330, 32);
  if (info) txt(info, W / 2, 538, "600 {s}px Montserrat", 24, 320, "#e6f0ff", 0.12);
  // 3) Zeilen
  rows.forEach((r, i) => {
    const top = T_R1 + i * T_ROW, cy = top + 37, q = !r.out && i < qualify, m = !r.out && !q && i < qualify + maybe;
    const col = r.out ? "#6c7690" : "#fff";
    // Platz (Feld bleibt aus der Vorlage, nur die Zahl wird ersetzt; nicht weiter = Feld abgedunkelt)
    wipe(x, base, 84, 88, top + 13, 36, 50);
    if (!q && !m) { x.save(); para(x, 60, top + 6, 83, 62, 13); x.fillStyle = "rgba(2,8,26,.62)"; x.fill(); x.restore(); }
    if (m) { x.save(); para(x, 60, top + 6, 83, 62, 13); x.strokeStyle = "#f2c14e"; x.lineWidth = 3; x.stroke(); x.restore(); }
    txt(String(i + 1), 103, cy, '{s}px "Bebas Neue"', 54, 40, q || m ? "#fff" : "#aab8d6", 0.2);
    // Plattform + Name
    wipe(x, base, 440, 150, top + 8, 288, 58);
    let nx = 160; const cw = chip(x, r.platform, nx, cy, 30); nx += cw ? cw + 16 : 0;
    slant(x, String(r.name).toUpperCase(), nx, cy, { font: '{s}px "Bebas Neue"', size: 50, maxW: 440 - nx, min: 22, fill: col, align: "left", skew: 0.2 });
    // Zahlen
    [r.sp, r.s, r.u, r.n, (r.td > 0 ? "+" : "") + r.td].forEach((v, k) => {
      const [mid, clean] = T_NUM[k], w = 2 * (mid - clean) - 10;
      wipe(x, base, clean, clean + 5, top + 8, w, 58);
      txt(String(v), mid, cy, '{s}px "Bebas Neue"', 50, w, col, 0);
    });
    // Punkte (Feld bleibt, Zahl neu)
    wipe(x, base, 985, 990, top + 9, 56, 56);
    txt(String(r.p), 1015, cy, '{s}px "Bebas Neue"', 54, 52, r.out ? "#aab8d6" : "#fff", 0.2);
  });
  return c.toBuffer("image/png");
}
