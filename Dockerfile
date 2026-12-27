# ==============================================================================
# Stage 1: Build Frontend SPA Assets (Vite + TypeScript + Tailwind v4)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first for optimal layer caching
COPY package.json package-lock.json* ./
RUN npm install

# Copy application source
COPY . .

# Optional build-time Vite environment variables for client bundle
ARG VITE_GOOGLE_MAPS_API_KEY=""
ARG VITE_GOOGLE_MAPS_MAP_ID="DEMO_MAP_ID"
ENV VITE_GOOGLE_MAPS_API_KEY=${VITE_GOOGLE_MAPS_API_KEY}
ENV VITE_GOOGLE_MAPS_MAP_ID=${VITE_GOOGLE_MAPS_MAP_ID}

# Compile production client bundle into /app/dist
RUN npm run build

# ==============================================================================
# Stage 2: Production Server Runtime (Express API Proxy + Static SPA Host)
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Copy package manifests and install dependencies (including tsx runtime loader)
# Must run before setting NODE_ENV=production so tsx (in devDependencies) is installed
COPY package.json package-lock.json* ./
RUN npm install --include=dev && npm cache clean --force

# Copy built frontend assets from builder stage
COPY --from=builder /app/dist ./dist

# Copy server entry point, shared MTA telemetry cache, and Firebase config
COPY server.ts tsconfig.json ./
COPY src ./src
COPY firebase-applet-config.json* firebase-blueprint.json* firestore.rules* ./

# Set production runtime environment after dependencies are installed
ENV NODE_ENV=production
ENV PORT=3000

# Run as non-root user for private server security
RUN chown -R node:node /app
USER node

EXPOSE 3000

# Verify Express API & SIRI v2.0 proxy health
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/config/status || exit 1

CMD ["./node_modules/.bin/tsx", "server.ts"]
