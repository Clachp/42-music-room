FROM oven/bun:1-alpine

WORKDIR /app

# Copy dependency manifests first to leverage Docker layer caching
COPY package.json bun.lock* ./
COPY prisma ./prisma
COPY prisma.config.ts ./

# Install exact dependencies and generate Prisma 7 client at build time
RUN bun install --frozen-lockfile
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN ./node_modules/.bin/prisma generate

# Copy shared folder (resolves @shared/* alias from tsconfig.json)
COPY ../shared ./shared

# Copy application source code and compile production bundle
COPY src ./src
COPY tsconfig.json ./
RUN bun run build
RUN cp -r src/* dist/ 2>/dev/null || true

# Copy and configure production entrypoint from backend/
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

EXPOSE 4000

ENTRYPOINT ["./entrypoint.sh"]