#!/bin/sh
# Runs the app on a physical Android phone AND in a desktop browser at the same
# time, both talking to the same backend — no Android Studio required.
#
# Requires: Docker, and a phone connected by USB with debugging enabled.
# Target: Linux (uses --network host for the Vite container). The IP-detection and
# .env-writing steps also run on macOS for local development of this script, but the
# networking/USB steps are Linux-only.
#
# Usage: app/android-docker/dev-phone.sh
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
IMAGE=music-room-android-build
VITE_CONTAINER=music-room-vite-dev
ADB_KEYS_VOLUME=music-room-adb-keys

# ---------------------------------------------------------------------------
# 1. Detect the LAN IP and confirm it with the user
# ---------------------------------------------------------------------------

detect_ip() {
  if command -v ip >/dev/null 2>&1; then
    ip route get 1.1.1.1 2>/dev/null | sed -n 's/.*src \([0-9.]*\).*/\1/p' | head -1
  elif command -v ipconfig >/dev/null 2>&1; then
    ipconfig getifaddr en0 2>/dev/null
  fi
}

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

echo "Using DEV_HOST_IP=$DEV_HOST_IP"
echo

# ---------------------------------------------------------------------------
# 2. Write the gitignored .env files (safe to overwrite, never committed)
# ---------------------------------------------------------------------------

set_env_var() {
  file="$1"; key="$2"; value="$3"
  touch "$file"
  if grep -q "^${key}=" "$file" 2>/dev/null; then
    awk -v k="$key" -v v="$value" -F= 'BEGIN{OFS="="} $1==k{$0=k"="v; next} {print}' "$file" > "${file}.tmp"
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
# 6. Install on the phone over USB and launch it
# ---------------------------------------------------------------------------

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
    adb shell monkey -p com.musicroom.app -c android.intent.category.LAUNCHER 1
  '

echo
echo "Done."
echo "  Phone:   live-reload app, connected to http://$DEV_HOST_IP:5173"
echo "  Desktop: http://localhost:5173"
echo "  Both hit the same backend at http://$DEV_HOST_IP:4000 — same accounts, same rooms, live."
echo
echo "If this is a new IP and you use Google login, add this redirect URI in the"
echo "Google Cloud Console before testing login on the phone:"
echo "  http://$DEV_HOST_IP:4000/oauth/google/callback"
