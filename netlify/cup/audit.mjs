// 🧾 Protokoll / Bot-Log
//  • audit(text)                 – Eintrag des Bots selbst (löschen, Rollen, Kanäle …)
//  • audit(uid, text, channelId) – Admin-Aktion (wer hat was wo gemacht) – wie früher
// Ziel: Kanal „UT-Bot-Log“ (sonst der UT-Admin-Kanal). Fehler werden ignoriert – das Log darf nie etwas blockieren.
import { getConfig } from "./store.mjs";
import { discord } from "./discord.mjs";

const hhmm = () => new Intl.DateTimeFormat("de-AT", { timeZone: "Europe/Vienna", hour: "2-digit", minute: "2-digit" }).format(new Date());

export async function audit(a, b, c) {
  const text = b === undefined ? String(a) : `🛠️ <@${a}> · ${b}${c ? ` · in <#${c}>` : ""}`;
  console.log("[Bot-Log]", text.replace(/\n/g, " | ")); // auch in den Netlify-Logs sichtbar
  try {
    const cfg = await getConfig();
    const ch = cfg.channels?.audit || process.env.AUDIT_CHANNEL_ID || cfg.channels?.log;
    if (!ch) return;
    await discord(`/channels/${ch}/messages`, "POST", { content: `\`${hhmm()}\` ${text}`.slice(0, 1990), allowed_mentions: { parse: [] } });
  } catch { /* egal */ }
}

/** Slash-Befehl lesbar machen: /ut-admin anmeldeschluss · name: X */
export function describeCommand(data = {}) {
  const parts = [`/${data.name}`];
  const walk = (opts = []) => {
    for (const o of opts) {
      if (o.options) { parts.push(o.name); walk(o.options); }
      else if (o.value !== undefined) parts.push(`${o.name}: ${String(o.value).slice(0, 60)}`);
    }
  };
  walk(data.options);
  return parts.join(" ");
}

/** Button / Auswahl / Formular lesbar machen */
export function describeComponent(i = {}) {
  const id = i.data?.custom_id || "";
  let label = null;
  for (const row of i.message?.components || []) for (const c of row.components || [row]) {
    if (c.custom_id === id) label = c.label || c.placeholder || null;
    for (const cc of c.components || []) if (cc.custom_id === id) label = cc.label || cc.placeholder || null;
  }
  if (i.type === 5) {
    const vals = [];
    for (const r of i.data?.components || []) { const c = r.components?.[0] ?? r.component; if (c?.custom_id && c.value) vals.push(`${c.custom_id}: ${String(c.value).slice(0, 40)}`); }
    return `📝 Formular **${id.split(":")[0]}**${vals.length ? ` (${vals.join(" · ")})` : ""}`;
  }
  const v = i.data?.values?.length ? ` → ${i.data.values.slice(0, 5).join(", ")}` : "";
  return `🖱️ **${label || id.split(":").slice(0, 2).join(":")}**${v}`;
}
