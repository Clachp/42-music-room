#!/bin/sh
set -e

echo "🧹 Cleaning previous Prisma client..."
rm -rf ./node_modules/.prisma/client

# echo "🔧 Generating Prisma client..."
# npx prisma generate
# npx prisma migrate dev --name init

echo "🚀 Starting backend..."
npm run db:deploy
npm run start:dev