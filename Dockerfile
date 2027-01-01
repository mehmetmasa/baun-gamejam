FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN node -e "if (+process.versions.node.split('.')[1] < 23) process.exit(1)" \
    && npm ci --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim AS antivirus
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates clamav clamav-freshclam \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o node -g node -m 0750 /var/lib/clamav \
    && printf '%s\n' 'DatabaseDirectory /var/lib/clamav' 'DatabaseOwner node' \
        'DatabaseMirror database.clamav.net' 'Checks 12' 'TestDatabases yes' \
        'PidFile /tmp/freshclam.pid' > /etc/clamav/jam-freshclam.conf
USER node

FROM antivirus AS updater
CMD ["freshclam", "--config-file=/etc/clamav/jam-freshclam.conf", "--daemon", "--foreground"]

FROM antivirus AS app
USER root
WORKDIR /app
RUN install -d -o node -g node -m 0700 /app/data
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json tsconfig.json index.html *.js *.css ./
COPY assets/ ./assets/
COPY pages/ ./pages/
COPY server/ ./server/
COPY scripts/ ./scripts/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATABASE_PATH=/app/data/production.sqlite \
    CLAMSCAN_PATH=/usr/bin/clamscan NPM_CONFIG_CACHE=/tmp/npm-cache
USER node
EXPOSE 4173
CMD ["node", "--import", "tsx", "server/index.ts"]
