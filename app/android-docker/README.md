# Android setup — build, install, and configure

Two ways to get the app running on an Android device. Neither strictly requires
Android Studio.

- **Docker only** — build a real APK headlessly, install it with `adb`. No IDE at all.
- **Android Studio** — full IDE, needed if you want to drive builds/debugging from a GUI,
  or use the emulator (Docker path only supports physical devices).

Either way, before the app can actually talk to your backend from a phone, you need the
**network configuration** below — this is the part that breaks most often (it depends on
your machine's current LAN IP, which changes across networks/reboots).

## Prerequisites

| | Docker path | Android Studio path |
|---|---|---|
| Build tooling | Docker | Android Studio (bundles JDK + SDK) |
| Install on device | `adb` only (`sudo dnf install android-tools` on Fedora, `brew install android-platform-tools` on Mac) | included in Android Studio |
| Emulator | not supported — physical device only | supported |

## Path A — Docker (no Android Studio)

```bash
./app/android-docker/build-apk.sh
```

This builds the `music-room-android-build` image (cached after the first run), then
inside the container: `bun install` → `bun run build` → `bunx cap sync android` →
`./gradlew assembleDebug`, against your actual working copy of the repo.

Output: `app/android/app/build/outputs/apk/debug/app-debug.apk`

Install on a connected device:

```bash
adb devices                 # confirm the phone shows up as "device", not "unauthorized"
                             # (accept the "Allow USB debugging?" popup on the phone if prompted)
adb install -r app/android/app/build/outputs/apk/debug/app-debug.apk
```

The app icon ("Music Room") appears on the phone like any installed app. To launch it
straight from the terminal instead of tapping the icon:

```bash
adb shell monkey -p com.musicroom.app -c android.intent.category.LAUNCHER 1
```

## Path B — Android Studio

1. `bun run build && bunx cap sync android` (from `app/`) to make sure the native
   project has the latest web assets.
2. Open **`app/android`** specifically in Android Studio — not the repo root, not `app/`.
   (If Gradle sync doesn't start automatically, or you don't see
   `File → Sync Project with Gradle Files`, Android Studio didn't recognize the folder —
   close the project and re-open exactly `app/android`.)
3. Connect the phone by USB, accept the debugging prompt on the device, select it in the
   device dropdown next to the Run button.
4. ▶️ Run — builds, installs, and launches in one step.

If Gradle sync fails with `Unsupported class file major version ...`, your system JDK is
too new for Gradle. Go to
`Settings → Build, Execution, Deployment → Build Tools → Gradle` and set **Gradle JDK**
to the Embedded JDK, not a system one.

## Network configuration

The app and OAuth providers need to know how to reach your dev machine over the LAN —
`localhost` on the phone means the phone itself, not your computer. Every time your
machine's IP changes (new network, reboot, VPN...), these need updating:

| File | Variable | Value |
|---|---|---|
| `app/.env` | `VITE_API_URL` | `http://<your-lan-ip>:4000` |
| `serv/backend/src/index.ts` | `origins` array in `createCorsMiddleware` | add `http://<your-lan-ip>:5173` |
| `serv/.env` | `GOOGLE_REDIRECT_URI` | `http://<your-lan-ip>:4000/oauth/google/callback` |
| `serv/.env` | `GOOGLE_FRONTEND_REDIRECT_URI` | `http://<your-lan-ip>:5173/home` |

Find your LAN IP with `ipconfig getifaddr en0` (macOS) or `ip addr` / `hostname -I`
(Linux).

After editing, **restart both servers** — Vite and env vars are only read at startup:

```bash
# frontend (from app/)
pkill -f "vite --host"; bunx vite --host &

# backend
cd serv && docker compose restart backend
```

**Also required, one-time per new IP, and only doable by a human:** add
`http://<your-lan-ip>:4000/oauth/google/callback` to **Authorized redirect URIs** in the
Google Cloud Console for this OAuth client
(https://console.cloud.google.com/apis/credentials). You can keep the `localhost` entry
registered too — Google allows multiple. If you use Spotify login as well,
`SPOTIFY_REDIRECT_URI` in `serv/.env` needs the same treatment, registered on the
[Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

## Live reload (skip rebuilding for every change)

Once the app is installed once (either path above), you can point it at the Vite dev
server instead of its bundled assets — edits reflect on the phone instantly, no rebuild,
no resync, no reinstall.

1. Make sure `bun dev`/`bunx vite --host` is running and reachable at your LAN IP.
2. In `app/capacitor.config.ts`, add:
   ```ts
   server: {
     url: 'http://<your-lan-ip>:5173',
     cleartext: true
   }
   ```
3. `bunx cap sync android`
4. Reinstall once (Path A or B above). From then on, code changes reload automatically —
   no further build/sync/install needed.

**Before any real build** (Docker script, distributing an APK, a release build), remove
the `server` block again — otherwise the app ships pointing at your dev machine instead
of bundling its own assets.

## Troubleshooting

- **`config 2.xml` / stray duplicate resource files** — Android resource filenames can't
  contain spaces (macOS Finder appends " 2" to duplicated files). If a build fails on an
  invalid resource filename, delete the stray copy and `git rm` it if tracked.
- **On Apple Silicon Macs**: AAPT2 (Android's resource compiler, x86_64-only on Linux)
  can fail under Docker Desktop's Rosetta emulation (`rosetta error` /
  `AAPT2 ... Daemon startup failed`). Add `--platform linux/amd64` to the `docker build`
  / `docker run` calls to force full QEMU emulation instead — slower, but works. Not an
  issue on native x86_64 Linux (e.g. Fedora).
- **`adb devices` shows `unauthorized`** — the ADB daemon restarted and needs
  re-confirmation. Check the phone screen for the "Allow USB debugging?" popup.
- **Gradle toolchain errors mentioning a specific `languageVersion`** — a Capacitor
  plugin requires a newer JDK than the image/IDE has. `@capacitor/geolocation` needs
  JDK 21 (already reflected in `Dockerfile`'s base image).
