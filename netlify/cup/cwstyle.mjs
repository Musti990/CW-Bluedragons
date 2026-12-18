// Gemeinsame Bausteine für die Cup-Grafiken im Stadion-Look (Vorlagen von Musti990, Dez. 2026):
// schräge Schrift, Reiter mit schrägen Enden, leuchtende Kästen, schräge Ergebnis-Felder, Plattform-Chips.
import { loadImage } from "@napi-rs/canvas";
import path from "node:path";
import { assetDir } from "./image.mjs";

export const C = { BLUE: "#1e90ff", CYAN: "#3fb4ff", ICE: "#9fdcff", TEXT: "#f4f8ff", MUTED: "#8796b8", GOLD: "#f2c94c" };
export const PF = { ps: "PS5", xbox: "XBOX", pc: "PC" };
const PF_COL = { ps: "#2f7bff", xbox: "#22c55e", pc: "#aeb8cc" };

const imgs = new Map();
export async function asset(file) {
  if (!imgs.has(file)) imgs.set(file, await loadImage(path.join(assetDir(), file)));
  return imgs.get(file);
}

export const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
/** Parallelogramm (schräg nach rechts), k = Versatz oben */
export function para(x, X, Y, w, h, k) { x.beginPath(); x.moveTo(X + k, Y); x.lineTo(X + w, Y); x.lineTo(X + w - k, Y + h); x.lineTo(X, Y + h); x.closePath(); }

export function fitSize(x, text, font, size, maxW, min = 10) {
  let s = size; x.font = font.replace("{s}", s);
  while (s > min && x.measureText(text).width > maxW) { s--; x.font = font.replace("{s}", s); }
  return s;
}

/**
 * Schräge (kursive) Schrift. fill: Farbe oder (x, fs) => Verlauf. Gibt die Breite zurück.
 * Bebas Neue hat keinen Kursiv-Schnitt, deshalb wird die Schrift per Scherung schräg gestellt.
 */
export function slant(x, text, X, Y, { font, size, maxW = 9999, min = 10, fill = "#fff", align = "center", skew = 0.2, glow = null, blur = 18 }) {
  const fs = fitSize(x, text, font, size, maxW, min);
  x.save(); x.textAlign = align; x.textBaseline = "middle"; x.translate(X, Y); x.transform(1, 0, -skew, 1, 0, 0);
  if (glow) { x.shadowColor = glow; x.shadowBlur = blur; }
  x.fillStyle = typeof fill === "function" ? fill(x, fs) : fill;
  x.fillText(text, 0, fs * 0.04);
  const w = x.measureText(text).width; x.restore(); return w;
}
/** Metall-Verlauf (weiß → hellblau) für große Titel */
export const metal = (x, fs) => { const g = x.createLinearGradient(0, -fs / 2, 0, fs / 2); g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#dcecff"); g.addColorStop(1, "#7fb6ff"); return g; };
export const gold = (x, fs) => { const g = x.createLinearGradient(0, -fs / 2, 0, fs / 2); g.addColorStop(0, "#fff6cf"); g.addColorStop(0.5, "#ffd76a"); g.addColorStop(1, "#d99a1e"); return g; };

/** Leuchtender Kasten */
export function glowBox(x, X, Y, w, h, { r = 10, fill = "rgba(2,12,34,.9)", stroke = C.CYAN, lw = 2, blur = 16 } = {}) {
  x.save(); rr(x, X, Y, w, h, r); x.fillStyle = fill; x.fill();
  x.shadowColor = stroke; x.shadowBlur = blur; x.strokeStyle = stroke; x.lineWidth = lw; rr(x, X, Y, w, h, r); x.stroke(); x.restore();
}

/** Reiter mit schrägen Enden (z. B. „ACHTELFINALE“, „SPIELTAG 1“) – mittig auf cx/cy */
export function tab(x, cx, cy, text, { h = 34, size = 26, pad = 26, color = "#fff", stroke = C.CYAN, minW = 0, maxW = 9999 } = {}) {
  x.font = `${size}px "Bebas Neue"`;
  const w = Math.min(maxW, Math.max(minW, x.measureText(text).width + pad * 2 + h * 0.5)), k = h * 0.32, X = cx - w / 2, Y = cy - h / 2;
  x.save();
  const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, "rgba(14,44,100,.95)"); g.addColorStop(1, "rgba(3,14,40,.95)");
  para(x, X, Y, w, h, k); x.fillStyle = g; x.fill();
  x.shadowColor = stroke; x.shadowBlur = 14; x.strokeStyle = stroke; x.lineWidth = 2; para(x, X, Y, w, h, k); x.stroke(); x.restore();
  slant(x, text, cx, cy + 1, { font: '{s}px "Bebas Neue"', size, maxW: w - h, fill: color, glow: "rgba(63,180,255,.6)", blur: 8 });
  return w;
}

/** Plattform-Chip (PS5 / XBOX / PC), linke Kante X, Mitte yMid. Gibt die Breite zurück (0 ohne Plattform). */
export function chip(x, platform, X, yMid, h = 22) {
  const label = PF[platform]; if (!label) return 0;
  x.save(); x.font = `800 ${Math.round(h * 0.5)}px Montserrat`;
  const w = Math.max(h * 1.9, x.measureText(label).width + h * 0.9);
  rr(x, X, yMid - h / 2, w, h, h * 0.32); x.fillStyle = "rgba(2,10,28,.85)"; x.fill();
  x.strokeStyle = PF_COL[platform]; x.lineWidth = 1.8; x.shadowColor = PF_COL[platform]; x.shadowBlur = 6; rr(x, X, yMid - h / 2, w, h, h * 0.32); x.stroke(); x.shadowBlur = 0;
  x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(label, X + w / 2, yMid + 1);
  x.restore(); return w;
}

/** Schräges Ergebnis-Feld mit Zahl (state: "win" | "lose" | "open") */
export function scoreCell(x, X, Y, w, h, text, state = "open", size = Math.round(h * 0.78)) {
  const k = h * 0.28;
  x.save();
  const g = x.createLinearGradient(0, Y, 0, Y + h);
  if (state === "win") { g.addColorStop(0, "#2f8dff"); g.addColorStop(1, "#0b4fc4"); }
  else if (state === "lose") { g.addColorStop(0, "#173a78"); g.addColorStop(1, "#0b2253"); }
  else { g.addColorStop(0, "rgba(20,60,130,.75)"); g.addColorStop(1, "rgba(8,28,70,.75)"); }
  para(x, X, Y, w, h, k); x.fillStyle = g; x.fill();
  x.strokeStyle = state === "win" ? "#8fd0ff" : "rgba(120,180,255,.45)"; x.lineWidth = 1.5; para(x, X, Y, w, h, k); x.stroke();
  x.restore();
  if (text != null && text !== "") slant(x, String(text), X + w / 2, Y + h / 2 + 1, { font: '{s}px "Bebas Neue"', size, maxW: w - k - 4, fill: state === "lose" ? "#b9c6e0" : "#fff" });
}

/** Leuchtende Verbindungslinie */
export function glowLine(x, pts, on) {
  x.save(); x.strokeStyle = on ? C.CYAN : "rgba(110,170,255,.35)"; x.lineWidth = on ? 3 : 2; x.lineJoin = "round";
  if (on) { x.shadowColor = C.BLUE; x.shadowBlur = 12; }
  x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.restore();
}

/** Untertitel mit Strichen links und rechts (wie „— UT CUP MONTAG —“) */
export function subLine(x, text, cx, cy, { size = 20, maxW = 760 } = {}) {
  const T = String(text).toUpperCase();
  const fs = fitSize(x, T, "700 {s}px Montserrat", size, maxW, 10);
  x.save(); x.letterSpacing = `${Math.round(fs * 0.12)}px`; x.font = `700 ${fs}px Montserrat`;
  const w = x.measureText(T).width;
  x.fillStyle = "#e9f2ff"; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 6; x.fillText(T, cx, cy);
  x.shadowBlur = 10; x.shadowColor = C.BLUE; x.fillStyle = C.CYAN;
  x.fillRect(cx - w / 2 - 70, cy - 1.5, 50, 3); x.fillRect(cx + w / 2 + 20, cy - 1.5, 50, 3);
  x.restore();
}

export const winnerOf = (m) => (m?.status !== "fertig" ? null : m.h > m.a || (m.h === m.a && m.pen && m.pen[0] > m.pen[1]) ? m.home : m.away);

/**
 * Text aus der Vorlage entfernen, ohne zu verwischen: eine textfreie Pixel-Spalte (col) derselben Zeilen
 * wird waagerecht über das Rechteck gezogen. Verläufe und Trennlinien von oben nach unten bleiben so erhalten.
 */
export function wipe(x, src, col, X, Y, w, h) {
  x.save(); x.imageSmoothingEnabled = false;
  x.drawImage(src, col, Y, 1, h, X, Y, w, h);
  x.restore();
}
