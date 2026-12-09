# syntax=docker/dockerfile:1.7
# ---- 1. production dependencies for the API ----------------------------------
FROM node:22-alpine AS api-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- 2. build the React app ----------------------------------------------------
FROM node:22-alpine AS web-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_URL=""
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

# ---- 3. runtime: one small image serving API + static app -------------------
FROM node:22-alpine AS runtime
RUN apk add --no-cache tini
ENV NODE_ENV=production \
    PORT=5000 \
    UPLOADS_DIR=/app/uploads
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --from=api-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend ./backend
COPY --from=web-build --chown=node:node /app/frontend/dist ./frontend/dist
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "backend/server.js"]
