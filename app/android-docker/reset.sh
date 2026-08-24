#!/bin/sh
# Resets the Docker/Podman state used by dev-phone.sh, at different levels.
# Doesn't rebuild or relaunch anything — run dev-phone.sh (optionally --usb)
# afterward to start back up.
#
# Usage: app/android-docker/reset.sh <level>
#
#   soft   Restart the backend + Vite containers. Keeps the database and
#          everything else untouched. Use when something is just stuck.
#
#   data   Also wipes the database (docker compose down -v) and removes the
#          Vite/adb-reverse containers. Keeps the built Docker image, so the
#          next dev-phone.sh run skips the (slow) image rebuild. Use for a
#          clean app/DB state without waiting on a full rebuild.
#
#   full   Everything in "data", plus removes the Android build image and the
#          adb-keys volume. Next dev-phone.sh run rebuilds from scratch, as
#          if this were the very first launch on this machine. The phone will
#          ask for USB debugging authorization again. Use when in doubt about
#          whether stale state (image, keys) is the cause of a problem.
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
IMAGE=music-room-android-build
VITE_CONTAINER=music-room-vite-dev
ADB_REVERSE_CONTAINER=music-room-adb-reverse
ADB_KEYS_VOLUME=music-room-adb-keys

LEVEL="$1"

case "$LEVEL" in
  soft|data|full) ;;
  *)
    echo "Usage: $0 <soft|data|full>" >&2
    echo >&2
    echo "  soft  restart backend + Vite, nothing else touched" >&2
    echo "  data  also wipes the DB and Vite/adb-reverse containers, keeps the image" >&2
    echo "  full  everything in 'data', plus the Docker image and adb-keys volume" >&2
    exit 1
    ;;
esac

echo "Reset level: $LEVEL"
echo

if [ "$LEVEL" = "soft" ]; then
  echo "Restarting backend..."
  (cd "$REPO_ROOT/serv" && docker compose restart db backend)

  echo "Restarting Vite..."
  docker restart "$VITE_CONTAINER" >/dev/null 2>&1 || echo "  (no $VITE_CONTAINER container to restart)"

  echo "Done."
  exit 0
fi

echo "Stopping backend and wiping its database volume..."
(cd "$REPO_ROOT/serv" && docker compose down -v --remove-orphans)

echo "Removing Vite and adb-reverse containers..."
docker rm -f "$VITE_CONTAINER" "$ADB_REVERSE_CONTAINER" >/dev/null 2>&1 || true

if [ "$LEVEL" = "full" ]; then
  echo "Removing the Android build image..."
  docker rmi "$IMAGE" >/dev/null 2>&1 || true

  echo "Removing the adb-keys volume (phone will need to re-authorize USB debugging)..."
  docker volume rm "$ADB_KEYS_VOLUME" >/dev/null 2>&1 || true
fi

echo
echo "Done. Run dev-phone.sh (optionally --usb) to start back up."
