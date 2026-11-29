#!/bin/sh
set -e

echo "Applying pending Prisma migrations..."
./node_modules/.bin/prisma migrate deploy

if [ "$#" -gt 0 ]; then
  exec "$@"
else
  echo "Starting Music Room backend API..."
  exec bun run start
fi