// Pro-Clubs-Spielplan: erledigt /verein, /ergebnisse, /abo, /abos, /abos-stop, /spielplan-taeglich im Hintergrund.
// interactions.js antwortet Discord sofort ("Bot denkt nach …") und stößt diesen Worker an,
// weil Suche + Grafik länger als 3 Sekunden dauern. Nur mit dem Geheimwert CRON_SECRET aufrufbar.
import { runCommand } from "../proclubs/service.mjs";

export default async (req) => {
  if (!process.env.CRON_SECRET || req.headers.get("x-worker-secret") !== process.env.CRON_SECRET) return new Response("Nicht autorisiert", { status: 401 });
  let job;
  try { job = await req.json(); } catch { return new Response("Ungültige Anfrage", { status: 400 }); }
  await runCommand(job);
  return new Response("ok");
};
