#!/bin/sh
set -e

echo "🧹 Cleaning previous Prisma client..."
rm -rf ./node_modules/.prisma/client

echo "🔧 Generating Prisma client..."
npx prisma generate

echo "🚀 Starting backend..."
npm run start