// Testbilder mit erfundenen Daten erzeugen: node beispielbilder/testbilder.mjs
import fs from "node:fs";
import path from "node:path";
import { tableImage, groupPhaseImage, roundImage } from "../netlify/cup/graphics.mjs";
import { bracketImage } from "../netlify/cup/bracketgfx.mjs";
const out = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const P = { Dragon_Ace: "ps", BlueStorm: "xbox", KingKai: "pc", Nexo10: "ps", ShadowFC: "ps", Volt: "xbox", Mo_Salah7: "ps", Zico: "pc", Rakete: "ps", ElTigre: "xbox", Lumo: "pc", Faisal99: "ps", Kaito: "xbox", Ronny: "ps", Blitz: "ps", Leo_GOAT: "pc" };
const rows = [
  { name: "Dragon_Ace", platform: "ps", sp: 3, s: 3, u: 0, n: 0, td: 7, p: 9 },
  { name: "BlueStorm", platform: "xbox", sp: 3, s: 1, u: 1, n: 1, td: 1, p: 4 },
  { name: "KingKai", platform: "pc", sp: 3, s: 1, u: 0, n: 2, td: -2, p: 3 },
  { name: "Nexo10", platform: "ps", sp: 3, s: 0, u: 1, n: 2, td: -6, p: 1 },
];
fs.writeFileSync(path.join(out, "1-tabelle-gruppe-a.png"), await tableImage({ title: "Live-Tabelle", sub: "UT Cup Montag", label: "Gruppe A", info: "K.-o.-Phase: Platz 1 + 2", rows, qualify: 2 }));
const rows5 = [...rows.slice(0, 3), { name: "Faisal99", platform: "ps", sp: 3, s: 0, u: 1, n: 2, td: -4, p: 1 }, { name: "Ronny", platform: "xbox", sp: 3, s: 0, u: 0, n: 3, td: -9, p: 0, out: true }];
fs.writeFileSync(path.join(out, "1b-tabelle-5er-gruppe.png"), await tableImage({ title: "Live-Tabelle", sub: "UT Cup Freitag", label: "Gruppe B", info: "K.-o.-Phase: Platz 1 + 2", rows: rows5, qualify: 2, maybe: 1 }));
const m = (home, away, h, a, pen) => ({ home, away, h, a, pen, hp: P[home], ap: P[away] });
const days = [
  { round: 1, matches: [m("Dragon_Ace", "Nexo10", 3, 0), m("BlueStorm", "KingKai", 2, 2)] },
  { round: 2, matches: [m("Dragon_Ace", "KingKai", 2, 1), m("Nexo10", "BlueStorm", 1, 3)] },
  { round: 3, matches: [m("BlueStorm", "Dragon_Ace", null, null), m("KingKai", "Nexo10", null, null)] },
];
fs.writeFileSync(path.join(out, "2-spielplan-gruppe-a.png"), await groupPhaseImage({ title: "Gruppenphase", sub: "UT Cup Montag", label: "Gruppe A", days }));
// K.-o. mit 16 Spielern: Achtelfinale fertig, Viertelfinale halb gespielt
const names = Object.keys(P);
const ko = [];
const mk = (round, slot, home, away, h, a, extra = {}) => ko.push({ phase: "ko", round, slot, home, away, h, a, status: h == null ? "offen" : "fertig", ...extra });
const af = [[0, 15, 3, 1], [7, 8, 2, 2, [4, 3]], [3, 12, 1, 0], [4, 11, 0, 2], [1, 14, 4, 2], [6, 9, 1, 3], [2, 13, 2, 0], [5, 10, 1, 1, [2, 4]]];
af.forEach(([i, j, h, a, pen], s) => mk(1, s, names[i], names[j], h, a, pen ? { pen } : {}));
const t = { name: "UT Cup Montag", koSize: 16, matches: ko };
const win = (r) => (r.h > r.a || (r.h === r.a && r.pen && r.pen[0] > r.pen[1]) ? r.home : r.away);
const W1 = ko.filter((x) => x.round === 1).map(win);
mk(2, 0, W1[0], W1[1], 2, 1); mk(2, 1, W1[2], W1[3], 0, 1); mk(2, 2, W1[4], W1[5], null, null); mk(2, 3, W1[6], W1[7], null, null);
fs.writeFileSync(path.join(out, "3-turnierbaum-laufend.png"), await bracketImage(t, P));
// Fertiges Turnier
ko.find((x) => x.round === 2 && x.slot === 2).h = 3; Object.assign(ko.find((x) => x.round === 2 && x.slot === 2), { a: 1, status: "fertig" });
Object.assign(ko.find((x) => x.round === 2 && x.slot === 3), { h: 2, a: 2, pen: [5, 4], status: "fertig" });
const W2 = ko.filter((x) => x.round === 2).sort((a, b) => a.slot - b.slot).map(win);
mk(3, 0, W2[0], W2[1], 2, 0); mk(3, 1, W2[2], W2[3], 1, 2);
const sf = ko.filter((x) => x.round === 3);
const lose = (r) => (win(r) === r.home ? r.away : r.home);
mk(4, 0, win(sf[0]), win(sf[1]), 3, 2, { final: true }); mk(4, 1, lose(sf[0]), lose(sf[1]), 2, 1, { p3: true });
fs.writeFileSync(path.join(out, "4-turnierbaum-fertig.png"), await bracketImage(t, P));
const vf = ko.filter((x) => x.round === 2).sort((a, b) => a.slot - b.slot).map((r) => ({ home: r.home, away: r.away, h: r.h, a: r.a, pen: r.pen, hp: P[r.home], ap: P[r.away] }));
fs.writeFileSync(path.join(out, "5-k.o.-runde-viertelfinale.png"), await roundImage({ title: "Viertelfinale", sub: "UT Cup Montag", matches: vf }));
console.log("fertig");
