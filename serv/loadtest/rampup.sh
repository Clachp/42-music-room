#!/bin/bash
# Ramp-up load test: hits Auth, Room and Delegation at increasing concurrency
# from inside the apache_bench container. Requires seed.sh to have been run
# first (re-run seed.sh if the token is older than 15min).
#
# rampup-inner.sh is baked into the loadtest image at /usr/local/bin/rampup.sh
# (see Dockerfile) — if you edit rampup-inner.sh, rebuild the image first:
#   docker compose build loadtest
set -euo pipefail

cd "$(dirname "$0")"
mkdir -p results
OUT="results/$(date +%Y%m%d-%H%M%S).txt"

echo '{"email":"loadtest1@example.com","password":"LoadTest123!"}' > data/login.json

docker cp data/. apache_bench:/data/

echo "== Ramp-up results (also saved to $OUT) =="
echo
docker exec apache_bench rampup.sh | tee "$OUT"

echo
echo "Saved to: $OUT"
