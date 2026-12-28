# ==============================================================================
# Stage 1: Build Frontend SPA & Bundle Express Server (Vite + esbuild)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first for optimal layer caching
COPY package.json package-lock.json* ./
RUN npm install --include=dev --no-audit --no-fund && npm cache clean --force

# Copy application source (secrets & .env* excluded via .dockerignore)
COPY . .

# Optional build-time Vite variables for client bundle.
# NOTE: VITE_GOOGLE_MAPS_API_KEY is a public browser key bundled into client JS;
# always restrict it by HTTP referrer and API scope in Google Cloud Console.
ARG VITE_GOOGLE_MAPS_API_KEY=""
ARG VITE_GOOGLE_MAPS_MAP_ID="DEMO_MAP_ID"
ARG VITE_GA_MEASUREMENT_ID=""

# Pass build args only to the build command so they are not persisted as image ENV vars
RUN VITE_GOOGLE_MAPS_API_KEY="${VITE_GOOGLE_MAPS_API_KEY}" \
    VITE_GOOGLE_MAPS_MAP_ID="${VITE_GOOGLE_MAPS_MAP_ID}" \
    VITE_GA_MEASUREMENT_ID="${VITE_GA_MEASUREMENT_ID}" \
    npm run build

# Bundle server.ts into standalone ESM module so tsx, esbuild, and raw TS sources
# are excluded from the production runner image.
RUN ./node_modules/.bin/esbuild server.ts \
      --bundle \
      --platform=node \
      --format=esm \
      --target=node22 \
      --packages=external \
      --outfile=server.mjs

# Emit a minimal runtime package.json containing only Express & dotenv (exact ranges from package.json)
RUN node -e " \
  const fs = require('fs'); \
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); \
  const min = { \
    name: pkg.name + '-runtime', \
    private: true, \
    type: 'module', \
    dependencies: { \
      express: pkg.dependencies.express, \
      dotenv: pkg.dependencies.dotenv \
    } \
  }; \
  fs.writeFileSync('runner-package.json', JSON.stringify(min, null, 2)); \
"

# ==============================================================================
# Stage 2: Minimal Hardened Production Runtime (Non-Root, Read-Only App Files)
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Install only the two server runtime packages (no vite, tsx, firebase, or devDependencies)
COPY --from=builder /app/runner-package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Copy built SPA assets and bundled server, owned by root (read-only to non-root `node` user)
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.mjs ./server.mjs

ENV NODE_ENV=production
ENV PORT=3000

# Run as unprivileged non-root user
USER node

EXPOSE 3000

# Verify Express API & config status endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/config/status || exit 1

CMD ["node", "server.mjs"]
