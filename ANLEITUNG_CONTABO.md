# Bot auf Contabo (Coolify) statt Netlify

Der Bot-Code bleibt gleich. Neu ist nur der Ordner `contabo/` + `Dockerfile`:

| Datei | Aufgabe |
|---|---|
| `contabo/server.mjs` | ersetzt Netlify: ruft die Funktionen auf, liefert `public/` aus, startet die Zeitpläne aus `netlify.toml` |
| `contabo/blobs/` | ersetzt Netlify Blobs: alle Daten liegen als Dateien in `/data/blobs` |
| `contabo/import-netlify.mjs` | holt beim ersten Start alle Daten von Netlify |
| `Dockerfile` | baut den Container für Coolify |

Auf Netlify läuft weiterhin alles wie vorher, bis du umschaltest.

## 1. Coolify: neue App
1. **Projects → Botify Store → production → + New → Public Repository**
2. Repository-Link eintragen, Branch `main`, **Build Pack: Dockerfile**
3. **Domain:** `https://NAME.botifystore.eu` (mit https)
4. **Port:** `3000`
5. **Persistent Storage → + Add → Volume:**
   - Name: z. B. `NAME-daten`
   - Destination Path: `/data`

   **Wichtig**, sonst sind die Daten nach jedem Redeploy weg.

## 2. Environment Variables
Alle Variablen von Netlify übernehmen (Netlify → Site configuration → Environment variables), z. B.:
`DISCORD_TOKEN`, `DISCORD_PUBLIC_KEY`, `APPLICATION_ID`, `GUILD_ID`, `CRON_SECRET`, `TEAM_ROLE` …

Zusätzlich:
```
SITE_URL=https://NAME.botifystore.eu
NETLIFY_SITE_ID=<Site ID von Netlify>
NETLIFY_BLOBS_TOKEN=<Netlify-Token>
```
Die zwei `NETLIFY_…`-Werte werden nur für den einmaligen Daten-Import gebraucht.

## 3. DNS (Namecheap)
Advanced DNS → **A Record** → Host `NAME` → Value `109.199.108.50`

## 4. Deploy + prüfen
**Deploy** klicken. Im Log muss Folgendes stehen:
```
✔ Netlify-Import fertig: … Einträge
✔ … Funktionen geladen
✔ Bot-Server läuft auf Port 3000
```

## 5. Umschalten
1. Direkt vorher die neuesten Daten holen. Dafür in Coolify → **Terminal** eingeben:
   `node contabo/import-netlify.mjs --force`
2. Discord Developer Portal → General Information → **Interactions Endpoint URL**:
   `https://NAME.botifystore.eu/.netlify/functions/interactions` → Save.
3. Befehle neu registrieren: `https://NAME.botifystore.eu/.netlify/functions/register` öffnen.
   Beim Cup zusätzlich: `/api/cup/setup?key=…`
4. **Netlify pausieren**, sonst laufen die Zeitpläne doppelt:
   Netlify → Site → **Site configuration → General → Danger zone**, oder alle Variablen dort löschen.

## Gut zu wissen
- Daten: `/data/blobs/<speicher>/<eintrag>`
- Gesundheits-Check: `https://NAME.botifystore.eu/healthz` → `ok`
- Zeitpläne laufen im Server (UTC), wie bei Netlify – aber erst, wenn die Interactions Endpoint URL auf diesen Server zeigt (Schutz vor doppelten Posts). Immer laufen lassen: `SCHEDULES_ALWAYS=1`.
