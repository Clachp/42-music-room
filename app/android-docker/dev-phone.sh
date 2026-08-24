#!/bin/sh
# Runs the app on a physical Android phone AND in a desktop browser at the same
# time, both talking to the same backend — no Android Studio required.
#
# Requires: Docker, and a phone connected by USB with debugging enabled.
# Target: Linux (uses --network host for the Vite container). The IP-detection and
# .env-writing steps also run on macOS for local development of this script, but the
# networking/USB steps are Linux-only.
#
# Usage: app/android-docker/dev-phone.sh [--usb]
#
#   --usb   Skip LAN-IP detection entirely and tunnel everything over the USB
#           cable instead (adb reverse), rather than the phone's WiFi. Use this
#           when the phone and this machine can't reach each other directly —
#           e.g. a school network that puts WiFi and wired clients on separate
#           subnets/VLANs. The phone must stay plugged in by USB the whole time.
set -e

USB_MODE=0
for arg in "$@"; do
  case "$arg" in
    --usb) USB_MODE=1 ;;
  esac
done

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
IMAGE=music-room-android-build
VITE_CONTAINER=music-room-vite-dev
ADB_KEYS_VOLUME=music-room-adb-keys
ADB_REVERSE_CONTAINER=music-room-adb-reverse

# ---------------------------------------------------------------------------
# 1. Detect the LAN IP and confirm it with the user (--usb skips this: the
#    phone reaches this machine over the USB cable instead of the LAN, so
#    DEV_HOST_IP is just "localhost")
# ---------------------------------------------------------------------------

detect_ip() {
  if command -v ip >/dev/null 2>&1; then
    ip route get 1.1.1.1 2>/dev/null | sed -n 's/.*src \([0-9.]*\).*/\1/p' | head -1
  elif command -v ipconfig >/dev/null 2>&1; then
    ipconfig getifaddr en0 2>/dev/null
  fi
}

if [ "$USB_MODE" = "1" ]; then
  DEV_HOST_IP=localhost
  echo "USB mode: DEV_HOST_IP=localhost (keep the phone plugged in by USB the whole time)"
else
  DETECTED_IP=$(detect_ip || true)

  if [ -z "$DETECTED_IP" ]; then
    echo "Could not auto-detect a LAN IP."
    printf "Enter it manually: "
    read -r DEV_HOST_IP
  else
    echo "Detected LAN IP: $DETECTED_IP"
    echo
    echo "This will be used for:"
    echo "  - the app's dev server:  http://$DETECTED_IP:5173"
    echo "  - the backend API:       http://$DETECTED_IP:4000"
    echo "  - Google OAuth callback: http://$DETECTED_IP:4000/oauth/google/callback"
    echo "    (must be added to https://console.cloud.google.com/apis/credentials"
    echo "    if it isn't there already — Google rejects unregistered redirect URIs)"
    echo
    printf "Press Enter to use this IP, or type a different one: "
    read -r INPUT_IP
    DEV_HOST_IP=${INPUT_IP:-$DETECTED_IP}
  fi

  if [ -z "$DEV_HOST_IP" ]; then
    echo "No IP provided, aborting." >&2
    exit 1
  fi
fi

echo "Using DEV_HOST_IP=$DEV_HOST_IP"
echo

# ---------------------------------------------------------------------------
# 2. Write the gitignored .env files (safe to overwrite, never committed)
# ---------------------------------------------------------------------------

set_env_var() {
  file="$1"; key="$2"; value="$3"
  touch "$file"
  if grep -q "^${key}=" "$file" 2>/dev/null; then
    awk -v k="$key" -v v="$value" -F= 'BEGIN{OFS="="} $1==k{print k"="v; next} {print}' "$file" > "${file}.tmp"
    mv "${file}.tmp" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >> "$file"
  fi
}

set_env_var "$REPO_ROOT/app/.env" "VITE_API_URL" "http://$DEV_HOST_IP:4000"

set_env_var "$REPO_ROOT/serv/.env" "APP_URL" "http://$DEV_HOST_IP:5173"
set_env_var "$REPO_ROOT/serv/.env" "GOOGLE_REDIRECT_URI" "http://$DEV_HOST_IP:4000/oauth/google/callback"
set_env_var "$REPO_ROOT/serv/.env" "GOOGLE_FRONTEND_REDIRECT_URI" "http://$DEV_HOST_IP:5173/home"

# ---------------------------------------------------------------------------
# 3. Backend
# ---------------------------------------------------------------------------

echo "Starting backend..."
(cd "$REPO_ROOT/serv" && docker compose up -d db backend)

# ---------------------------------------------------------------------------
# 4. Vite, in a container, reachable on the LAN
# ---------------------------------------------------------------------------

docker build -t "$IMAGE" "$SCRIPT_DIR"

echo "Starting Vite dev server (host network, :5173)..."
docker rm -f "$VITE_CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$VITE_CONTAINER" \
  --network host \
  -v "$REPO_ROOT:/workspace" \
  -w /workspace/app \
  "$IMAGE" \
  sh -c 'bun install && bunx vite --host'

# ---------------------------------------------------------------------------
# 5. Build the live-reload APK (DEV_HOST_IP makes capacitor.config.ts point at
#    the Vite server started above instead of bundling assets)
# ---------------------------------------------------------------------------

echo "Building the APK (live-reload mode)..."
docker run --rm \
  -e DEV_HOST_IP="$DEV_HOST_IP" \
  -v "$REPO_ROOT:/workspace" \
  -w /workspace/app \
  "$IMAGE" \
  sh -c '
    set -e
    bun install
    bun run build
    bunx cap sync android
    cd android
    chmod +x gradlew
    ./gradlew assembleDebug --no-daemon
  '

APK_PATH="$REPO_ROOT/app/android/app/build/outputs/apk/debug/app-debug.apk"

# ---------------------------------------------------------------------------
# 6. Install on the phone over USB. In USB mode, don't launch it yet — the
#    reverse tunnel (step 7) isn't up yet, so the app would just open to a
#    dead page and need a manual relaunch. In LAN mode there's no such
#    dependency, so install and launch happen together as before.
#
#    A leftover adb-reverse container from a previous run (e.g. after a
#    partial/soft reset that didn't remove it) would still be holding the
#    USB device, causing this step to hang the same way two containers
#    fighting over it did before. Free it unconditionally first.
# ---------------------------------------------------------------------------

docker rm -f "$ADB_REVERSE_CONTAINER" >/dev/null 2>&1 || true

echo "Installing on the connected phone..."
docker run --rm \
  --privileged \
  --device=/dev/bus/usb:/dev/bus/usb \
  -v "$ADB_KEYS_VOLUME:/root/.android" \
  -v "$REPO_ROOT:/workspace" \
  "$IMAGE" \
  sh -c '
    set -e
    adb start-server
    adb wait-for-device
    adb install -r /workspace/app/android/app/build/outputs/apk/debug/app-debug.apk
    if [ "'"$USB_MODE"'" != "1" ]; then
      adb shell monkey -p com.musicroom.app -c android.intent.category.LAUNCHER 1
    fi
  '

# ---------------------------------------------------------------------------
# 7. USB mode only: keep a reverse-tunnel container alive so the phone's
#    localhost reaches this machine's localhost over the USB cable, then
#    launch the app only once the tunnel is confirmed up. Grabbing the USB
#    device again right after the install container (step 6) released it
#    can fail transiently, so this retries for up to ~20s instead of
#    relying on a single fixed delay.
# ---------------------------------------------------------------------------

if [ "$USB_MODE" = "1" ]; then
  echo "Starting adb reverse tunnel..."
  docker rm -f "$ADB_REVERSE_CONTAINER" >/dev/null 2>&1 || true
  docker run -d --name "$ADB_REVERSE_CONTAINER" \
    --privileged \
    --network host \
    --device=/dev/bus/usb:/dev/bus/usb \
    -v "$ADB_KEYS_VOLUME:/root/.android" \
    "$IMAGE" \
    sh -c '
      set -e
      adb start-server
      ok=0
      for i in 1 2 3 4 5 6 7 8 9 10; do
        if adb wait-for-device && adb reverse tcp:5173 tcp:5173 && adb reverse tcp:4000 tcp:4000; then
          ok=1
          break
        fi
        echo "USB not ready yet, retrying ($i/10)..."
        sleep 2
      done
      if [ "$ok" = "1" ]; then
        echo "Tunnel established."
        adb shell monkey -p com.musicroom.app -c android.intent.category.LAUNCHER 1 || true
      else
        echo "Failed to establish the tunnel after 10 attempts."
      fi
      tail -f /dev/null
    '

  echo "Waiting for the tunnel to come up..."
  count=0
  while [ "$count" -lt 30 ]; do
    if docker logs "$ADB_REVERSE_CONTAINER" 2>&1 | grep -q "Tunnel established."; then
      break
    fi
    if docker logs "$ADB_REVERSE_CONTAINER" 2>&1 | grep -q "Failed to establish the tunnel"; then
      echo "Tunnel failed to come up — check: docker logs $ADB_REVERSE_CONTAINER" >&2
      exit 1
    fi
    count=$((count + 1))
    sleep 1
  done
  if [ "$count" -ge 30 ]; then
    echo "Timed out waiting for the tunnel — check: docker logs $ADB_REVERSE_CONTAINER" >&2
    exit 1
  fi
fi

echo
echo "Ready to open on mobile."
if [ "$USB_MODE" = "1" ]; then
  echo "  Phone:   live-reload app, tunneled over USB to http://localhost:5173"
  echo "  Desktop: http://localhost:5173"
  echo "  Both hit the same backend at http://localhost:4000 — same accounts, same rooms, live."
  echo
  echo "  Keep the phone plugged in by USB — the tunnel container '$ADB_REVERSE_CONTAINER' must"
  echo "  keep running for the phone to reach this machine. Stop it with:"
  echo "    docker rm -f $ADB_REVERSE_CONTAINER"
else
  echo "  Phone:   live-reload app, connected to http://$DEV_HOST_IP:5173"
  echo "  Desktop: http://localhost:5173"
  echo "  Both hit the same backend at http://$DEV_HOST_IP:4000 — same accounts, same rooms, live."
  echo
  echo "If this is a new IP and you use Google login, add this redirect URI in the"
  echo "Google Cloud Console before testing login on the phone:"
  echo "  http://$DEV_HOST_IP:4000/oauth/google/callback"
fi
