// Macht aus den zwei Vorlagen „saubere“ Hintergründe: der Bereich mit Testdaten wird weich verwischt,
// Stadion, Logos, Titel, Podest und Publikum bleiben. Aufruf: node beispielbilder/vorlagen/vorbereiten.mjs
import sharp from "sharp";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import fs from "node:fs";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const out = path.resolve(here, "../../netlify/cup-assets");

async function clean(file, y0, y1, dst, { keep = [], dark = 0.5, sigma = 45 } = {}) {
  const src = path.join(here, file);
  const img = await loadImage(fs.readFileSync(src));
  const blur = await loadImage(await sharp(src).blur(sigma).png().toBuffer());
  const W = img.width, H = img.height, F = 40;
  const c = createCanvas(W, H), x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  // verwischte Ebene mit weichen Kanten oben/unten
  const t = createCanvas(W, H), tx = t.getContext("2d");
  tx.drawImage(blur, 0, 0);
  tx.fillStyle = `rgba(2,6,20,${dark})`; tx.fillRect(0, 0, W, H);
  tx.globalCompositeOperation = "destination-in";
  const g = tx.createLinearGradient(0, y0 - F, 0, y1 + F);
  const a = F / (y1 - y0 + 2 * F);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(a, "rgba(0,0,0,1)"); g.addColorStop(1 - a, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
  tx.fillStyle = g; tx.fillRect(0, 0, W, H);
  x.drawImage(t, 0, 0);
  // Teile unverändert zurücklegen – mit weichem Rand, damit keine Kante sichtbar ist
  for (const [kx, ky, kw, kh] of keep) {
    const svg = Buffer.from(`<svg xmlns='http://www.w3.org/2000/svg' width='${W}' height='${H}'><rect x='${kx + 14}' y='${ky + 14}' width='${kw - 28}' height='${kh - 28}' rx='30' fill='white'/></svg>`);
    const mask = await loadImage(await sharp(svg).blur(10).png().toBuffer());
    const p = createCanvas(W, H), px = p.getContext("2d");
    px.drawImage(img, 0, 0); px.globalCompositeOperation = "destination-in"; px.drawImage(mask, 0, 0);
    x.drawImage(p, 0, 0);
  }
  fs.writeFileSync(path.join(out, dst), await sharp(c.toBuffer("image/png")).jpeg({ quality: 92 }).toBuffer());
  console.log("ok", dst, W, H);
}
// Turnierbaum: Mitte verwischen, Siegerfeld (mit Lorbeer + Logo) behalten
await clean("vorlage-turnierbaum.png", 226, 790, "cw-tpl-bracket.jpg", { keep: [[560, 262, 552, 186]] });
// Hochformat ohne Titel (für Spielplan, K.-o.-Runden) und mit Titel „Live-Tabelle“
await clean("vorlage-tabelle.png", 222, 995, "cw-tpl-portrait.jpg");
await clean("vorlage-tabelle.png", 360, 995, "cw-tpl-table.jpg");
