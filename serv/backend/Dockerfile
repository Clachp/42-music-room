FROM oven/bun:1-alpine

WORKDIR /app

# 1. Manifests et configuration Prisma (contexte de build = serv/)
COPY package.json backend/bun.lock* ./
COPY prisma ./prisma
COPY prisma.config.ts ./

# 2. Installation des dépendances et génération du client Prisma 7
RUN bun install --frozen-lockfile
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN ./node_modules/.bin/prisma generate

# 3. Dossier partagé (@shared/* -> ../shared/* depuis ./src = /app/shared)
COPY ../shared ./shared

# 4. Code source, compilation et copie des assets statiques (openapi.yaml)
COPY src ./src
COPY tsconfig.json ./
RUN bun run build
RUN cp -r src/* dist/ 2>/dev/null || true

# 5. Script de démarrage (prisma migrate deploy + bun run start)
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh

EXPOSE 4000

ENTRYPOINT ["./entrypoint.sh"]