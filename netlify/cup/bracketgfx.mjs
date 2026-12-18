// K.-o.-Turnierbaum als Bild im CW-Stadion-Look (Vorlage cw-tpl-bracket.jpg: Stadion, Logos, Titel, Siegerfeld, Podest).
// Obere Hälfte läuft von links zur Mitte, untere Hälfte von rechts zur Mitte; in der Mitte Finale + Spiel um Platz 3.
import { createCanvas } from "@napi-rs/canvas";
import { fonts } from "./image.mjs";
import { KO_NAME } from "./data.mjs";
import { C, asset, rr, slant, metal, gold, glowBox, tab, chip, scoreCell, glowLine, subLine, fitSize, winnerOf } from "./cwstyle.mjs";

const W = 1672, H = 941;
const CENTER_Y = 572;          // Höhe des Finales = Mitte des Baums
const TOP = 372, BOTTOM = 772; // Bereich der ersten Runde
const ROW = 36, PAD = 5;
const BOX_H = PAD * 2 + ROW * 2 + 4;

function teamRow(x, name, platform, score, X, Y, w, state) {
  x.save(); rr(x, X, Y, w, ROW, 7); x.fillStyle = "rgba(10,32,76,.55)"; x.fill();
  x.strokeStyle = "rgba(90,160,255,.30)"; x.lineWidth = 1; rr(x, X, Y, w, ROW, 7); x.stroke(); x.restore();
  const narrow = w < 210, mid = Y + ROW / 2, cellW = narrow ? 38 : 46;
  let nx = X + (narrow ? 6 : 9);
  if (name) { const cw = chip(x, platform, nx, mid, narrow ? 17 : 21); nx += cw ? cw + (narrow ? 6 : 10) : 4; }
  const label = name ? String(name).toUpperCase() : "–", room = X + w - cellW - 8 - nx;
  x.save(); x.textAlign = "left"; x.textBaseline = "middle";
  fitSize(x, label, '{s}px "Bebas Neue"', 27, room, 19);
  x.beginPath(); x.rect(nx, Y, room, ROW); x.clip(); // sehr lange Namen abschneiden statt überlappen
  x.fillStyle = !name ? C.MUTED : state === "lose" ? C.MUTED : C.TEXT;
  x.fillText(label, nx, mid + 2); x.restore();
  scoreCell(x, X + w - cellW - 3, Y + 3, cellW, ROW - 6, score, score == null ? "open" : state, 26);
}

function matchBox(x, m, pf, X, Y, w, highlight = false) {
  glowBox(x, X, Y, w, BOX_H, { r: 10, stroke: highlight ? C.GOLD : m?.status === "fertig" ? C.CYAN : "rgba(80,160,255,.6)", blur: highlight ? 22 : 14 });
  const win = winnerOf(m), done = m?.status === "fertig", pens = !!m?.pen;
  const sc = (k) => (done ? `${k === 0 ? m.h : m.a}${pens ? "*" : ""}` : m?.codes?.[k] ?? null);
  const st = (n) => (!win ? "open" : win === n ? "win" : "lose");
  teamRow(x, m?.home, pf(m?.home), sc(0), X + PAD, Y + PAD, w - PAD * 2, st(m?.home));
  teamRow(x, m?.away, pf(m?.away), sc(1), X + PAD, Y + PAD + ROW + 4, w - PAD * 2, st(m?.away));
}

/** Siegerfeld der Vorlage: nur die Namenszeile wird neu geschrieben */
function champName(x, champ) {
  x.save();
  const g = x.createLinearGradient(0, 372, 0, 427); g.addColorStop(0, "rgb(0,16,44)"); g.addColorStop(1, "rgb(1,17,41)");
  x.fillStyle = g; x.shadowColor = "rgb(0,16,44)"; x.shadowBlur = 10; rr(x, 664, 373, 342, 53, 8); x.fill(); x.restore();
  const name = champ ? String(champ).toUpperCase() : "STEHT NOCH AUS";
  slant(x, name, W / 2, 400, { font: '{s}px "Bebas Neue"', size: 52, maxW: 320, min: 24, fill: champ ? gold : metal, glow: champ ? "rgba(242,180,60,.85)" : "rgba(63,180,255,.7)", blur: champ ? 26 : 14 });
}

/**
 * t: Turnier in/nach der K.-o.-Phase. platforms: { Spielername: "ps"|"xbox"|"pc" } (optional)
 * Sieger, die schon feststehen, stehen bereits in der nächsten Runde.
 */
export async function bracketImage(t, platforms = {}) {
  fonts();
  const pf = (n) => (n ? platforms[n] || null : null);
  const size = Math.min(16, Math.max(4, t.koSize || 8));
  const rounds = Math.round(Math.log2(size)), side = rounds - 1;
  const ko = t.matches.filter((m) => m.phase === "ko");
  const real = (r, s) => ko.find((m) => m.round === r && m.slot === s && !m.p3) || null;
  const loserOf = (m) => { const w = winnerOf(m); return w ? (w === m.home ? m.away : m.home) : undefined; };
  const at = (r, s) => real(r, s) || (r > 1 ? (() => { const a = at(r - 1, 2 * s), b = at(r - 1, 2 * s + 1); const h = winnerOf(a) || undefined, w = winnerOf(b) || undefined; return h || w ? { home: h, away: w, status: "offen" } : null; })() : null);
  const p3 = ko.find((m) => m.p3) || (() => { const a = at(rounds - 1, 0), b = at(rounds - 1, 1); const h = loserOf(a), w = loserOf(b); return h || w ? { home: h, away: w, status: "offen" } : null; })();
  const fin = at(rounds, 0), champ = winnerOf(fin);
  // 16 Spieler: direkt auf die Original-Vorlage schreiben (scharf). 4/8 Spieler: Aufbau unten.
  if (size === 16) { const { bracket16 } = await import("./bracket16.mjs"); return bracket16(t, { r1: [0,1,2,3,4,5,6,7].map((s) => at(1, s)), r2: [0,1,2,3].map((s) => at(2, s)), r3: [0,1].map((s) => at(3, s)), fin, p3 }, champ, pf); }

  const c = createCanvas(W, H), x = c.getContext("2d");
  x.drawImage(await asset("cw-tpl-bracket.jpg"), 0, 0, W, H);
  subLine(x, `${t.name} · CW Community World · Ultimate Team Cup`, W / 2, 243, { size: 19, maxW: 720 });
  champName(x, champ);

  // Spalten: die letzte Spalte jeder Seite liegt direkt neben dem Finale
  // Breiten je Runde: außen breiter (mehr Platz für Namen), zur Mitte hin schmaler
  const inner = W / 2 - 140, gap = 34;
  const colWs = { 1: [300], 2: [300, 290], 3: [226, 190, 190] }[side];
  const colW = (r) => colWs[r - 1];
  const colX = (r, right) => { let x0 = inner; for (let k = side; k >= r; k--) x0 -= colWs[k - 1] + (k < side ? gap : 0); return right ? W - x0 - colW(r) : x0; };
  const n1 = size / 4, vgap = n1 > 1 ? (BOTTOM - TOP - n1 * BOX_H) / (n1 - 1) : 0;
  const cy = (r, loc) => (r === 1 ? (n1 > 1 ? TOP + loc * (BOX_H + vgap) + BOX_H / 2 : CENTER_Y) : (cy(r - 1, 2 * loc) + cy(r - 1, 2 * loc + 1)) / 2);
  const pos = (r, s) => { const cnt = size / 2 ** r, half = cnt / 2, right = s >= half, loc = right ? s - half : s; return { X: colX(r, right), Y: cy(r, loc) - BOX_H / 2, right }; };
  const finW = 220, finX = W / 2 - finW / 2, finY = CENTER_Y - BOX_H / 2, p3Y = 682;

  for (let r = 1; r <= side; r++) {
    const n = size / 2 ** (r - 1), cnt = n / 2, name = (KO_NAME[n] || `Runde ${r}`).toUpperCase();
    for (const right of [false, true]) { const p = pos(r, right ? cnt / 2 : 0); tab(x, p.X + colW(r) / 2, p.Y - 26, name, { h: 34, size: 25, maxW: colW(r) }); }
    for (let s = 0; s < cnt; s++) {
      const m = at(r, s), { X, Y, right } = pos(r, s);
      let nx, ny;
      if (r < side) { const nb = pos(r + 1, Math.floor(s / 2)); nx = right ? nb.X + colW(r + 1) : nb.X; ny = nb.Y + BOX_H / 2; }
      else { nx = right ? finX + finW : finX; ny = CENTER_Y; }
      const sx = right ? X : X + colW(r), midX = sx + (nx - sx) / 2;
      glowLine(x, [[sx, Y + BOX_H / 2], [midX, Y + BOX_H / 2], [midX, ny], [nx, ny]], !!winnerOf(m));
    }
    for (let s = 0; s < cnt; s++) { const { X, Y } = pos(r, s); matchBox(x, at(r, s), pf, X, Y, colW(r)); }
  }

  tab(x, W / 2, finY - 28, "FINALE", { h: 40, size: 32, color: "#ffd76a", stroke: "#ffcf5a", minW: 200 });
  matchBox(x, fin, pf, finX, finY, finW, fin?.status === "fertig");
  tab(x, W / 2, p3Y - 26, "SPIEL UM PLATZ 3", { h: 34, size: 25, minW: 220 });
  matchBox(x, p3, pf, finX - 10, p3Y, finW + 20);
  return c.toBuffer("image/png");
}
