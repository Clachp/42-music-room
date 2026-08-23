#!/bin/sh
# Builds the Android debug APK without needing Android Studio installed.
# Run from anywhere; it locates the repo root itself.
#
# Usage: app/android-docker/build-apk.sh
set -e

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
IMAGE=music-room-android-build

docker build -t "$IMAGE" "$SCRIPT_DIR"

docker run --rm \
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

echo
echo "APK: $REPO_ROOT/app/android/app/build/outputs/apk/debug/app-debug.apk"
