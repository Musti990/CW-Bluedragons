#!/bin/sh
# Start im Container: erst (einmalig) Daten von Netlify holen, dann den Bot-Server starten
set -e
mkdir -p "${BLOBS_DIR:-/data/blobs}"
node contabo/import-netlify.mjs || echo "⚠️  Netlify-Import fehlgeschlagen – Server startet trotzdem (Import später von Hand: node contabo/import-netlify.mjs --force)"
exec node contabo/server.mjs
