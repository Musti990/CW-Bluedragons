# Bot-Server für Contabo / Coolify (statt Netlify)
FROM node:22-bookworm-slim

# Schriften + fontconfig für die Bilder (sharp / canvas)
RUN apt-get update \
 && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core ca-certificates tini \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Unsichtbarer Browser (Chromium) für den Pro-Clubs-Spielplan (VPG + ProLeague lesen)
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN npx playwright install --with-deps --only-shell chromium \
 && rm -rf /var/lib/apt/lists/*

# Original-Netlify-Paket nur für den einmaligen Daten-Import behalten,
# danach @netlify/blobs durch den lokalen Datei-Speicher ersetzen
COPY contabo/blobs /tmp/blobs-shim
RUN cp -r node_modules/@netlify/blobs node_modules/netlify-blobs-real \
 && rm -rf node_modules/@netlify/blobs \
 && cp -r /tmp/blobs-shim node_modules/@netlify/blobs

COPY . .
RUN chmod +x contabo/start.sh

ENV NODE_ENV=production \
    PORT=3000 \
    BLOBS_DIR=/data/blobs
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://localhost:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["sh", "contabo/start.sh"]
