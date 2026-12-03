FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
WORKDIR /app

COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
RUN npm ci --workspace backend --omit=dev --include-workspace-root=false \
    && install -d -m 0750 -o node -g node /data

COPY backend/src/ backend/src/
COPY backend/migrations/ backend/migrations/
COPY shared/ shared/
ENV NODE_ENV=production HOST=0.0.0.0 DATABASE_PATH=/data/vinyl-wave.sqlite
USER node
EXPOSE 3000
CMD ["node", "backend/src/server.js"]
