#!/bin/sh
set -e

# bun install
# bunx prisma generate
# bunx prisma db push

# Install deps into the container-owned node_modules volume (Linux),
# avoiding the EDEADLK from reading the host's macOS node_modules over the bind mount.
bun install
bunx prisma generate

bun run dev
