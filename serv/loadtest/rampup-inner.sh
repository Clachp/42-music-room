#!/bin/sh
# Runs *inside* the apache_bench container. Reads token/userid from /data (bind-mounted).
BASE="http://backend:4000"
TOKEN=$(cat /data/token.txt)
USERID=$(cat /data/userid.txt)
LEVELS="1 5 10 25 50 100 150"

bench() {
  label="$1"; url="$2"; c="$3"; mult="$4"; shift 4
  n=$((c * mult)); [ "$n" -lt 30 ] && n=30
  start=$(awk '{print $1}' /proc/uptime)
  results=$(seq 1 "$n" | xargs -P "$c" -I{} curl -s -o /dev/null -w "%{http_code}\n" "$@" "$url")
  end=$(awk '{print $1}' /proc/uptime)
  dur=$(echo "$end - $start" | bc)
  # /proc/uptime only has 0.01s resolution; floor very fast bursts to avoid a divide-by-zero
  awk "BEGIN{exit !($dur <= 0)}" && dur="0.01"
  ok=$(echo "$results" | grep -c "^200$")
  fail=$((n - ok))
  rps=$(echo "scale=2; $n / $dur" | bc)
  avg_ms=$(echo "scale=1; ($dur * 1000) / $n" | bc)
  printf "%-11s c=%-4s n=%-5s -> %8s req/s  %9s ms/req  %s/%s ok  %s failed  (%ss total)\n" \
    "$label" "$c" "$n" "$rps" "$avg_ms" "$ok" "$n" "$fail" "$dur"
}

echo "--- ROOM: GET /rooms?userId=... ---"
for c in $LEVELS; do
  bench "room" "$BASE/rooms?userId=$USERID" "$c" 20 -H "Cookie: accessToken=$TOKEN"
done

echo
echo "--- DELEGATION: GET /delegations ---"
for c in $LEVELS; do
  bench "delegation" "$BASE/delegations" "$c" 20 -H "Cookie: accessToken=$TOKEN"
done

echo
echo "--- AUTH: POST /api/login ---"
for c in $LEVELS; do
  bench "auth" "$BASE/api/login" "$c" 10 -X POST -H "Content-Type: application/json" -d @/data/login.json
done
