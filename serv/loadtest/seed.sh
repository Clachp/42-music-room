#!/bin/bash
# Seeds test data for the ramp-up load test (see loadtest/README.md).
# Run from the host: bash serv/loadtest/seed.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."
POSTGRES_USER=$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2-)
POSTGRES_DB=$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2-)

OUT_DIR="$SCRIPT_DIR/data"
mkdir -p "$OUT_DIR"

USER_COUNT=20
PASSWORD='LoadTest123!'

psql_exec() {
  docker exec -i postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A -c "$1"
}

echo "== Creating $USER_COUNT verified test users via the real signup API =="
: > "$OUT_DIR/users.txt"
for i in $(seq 1 "$USER_COUNT"); do
  email="loadtest${i}@example.com"
  curl -s -X POST http://localhost:4000/api/signup \
    -H "Content-Type: application/json" \
    -d "{\"username\":\"loadtest${i}\",\"email\":\"${email}\",\"password\":\"${PASSWORD}\",\"password_confirmation\":\"${PASSWORD}\"}" \
    > /dev/null
  echo "$email" >> "$OUT_DIR/users.txt"
done

echo "== Marking test users as email-verified =="
psql_exec "UPDATE \"User\" SET \"emailVerified\" = true WHERE email LIKE 'loadtest%@example.com';" > /dev/null

echo "== Logging in as loadtest1 to grab a fresh session =="
curl -s -i -X POST http://localhost:4000/api/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"loadtest1@example.com\",\"password\":\"${PASSWORD}\"}" \
  -c "$OUT_DIR/cookies.txt" > /dev/null

ACCESS_TOKEN=$(grep accessToken "$OUT_DIR/cookies.txt" | awk '{print $7}')
echo "$ACCESS_TOKEN" > "$OUT_DIR/token.txt"

USER1_ID=$(psql_exec "SELECT id FROM \"User\" WHERE email = 'loadtest1@example.com';")
USER2_ID=$(psql_exec "SELECT id FROM \"User\" WHERE email = 'loadtest2@example.com';")
echo "$USER1_ID" > "$OUT_DIR/userid.txt"

echo "== Seeding a room owned by loadtest1 (direct SQL, bypasses Spotify OAuth) =="
psql_exec "DELETE FROM \"Delegation\" WHERE \"roomId\" IN (SELECT id FROM \"Room\" WHERE name = 'Load Test Room'); DELETE FROM \"Room\" WHERE name = 'Load Test Room';" > /dev/null
psql_exec "INSERT INTO \"Room\" (name, \"isPublic\", \"ownerId\") VALUES ('Load Test Room', true, '${USER1_ID}');" > /dev/null
ROOM_ID=$(psql_exec "SELECT id FROM \"Room\" WHERE name = 'Load Test Room' AND \"ownerId\" = '${USER1_ID}';")
echo "$ROOM_ID" > "$OUT_DIR/roomid.txt"

echo "== Seeding a delegation (loadtest1 -> loadtest2, accepted) =="
psql_exec "INSERT INTO \"Delegation\" (\"ownerId\", \"delegateId\", \"roomId\", role, status, \"updatedAt\") VALUES ('${USER1_ID}', '${USER2_ID}', ${ROOM_ID}, 'GUEST', 'ACCEPTED', now());" > /dev/null

echo
echo "Seed complete:"
echo "  users:   $USER_COUNT verified accounts (loadtest1..${USER_COUNT}@example.com / ${PASSWORD})"
echo "  room:    id=$ROOM_ID owned by loadtest1 (id=$USER1_ID)"
echo "  token:   $OUT_DIR/token.txt (15min access token for loadtest1)"
echo "  userid:  $OUT_DIR/userid.txt (loadtest1's id, for ?userId= params)"
