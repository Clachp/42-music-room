# Android setup — build, install, and configure

Three ways to get the app running on an Android device. None of them strictly
requires Android Studio.

- **`dev-phone.sh`** — one command: starts the backend + a Vite dev server reachable
  on the LAN, builds a live-reload APK, installs it on a USB-connected phone, and
  launches it. Use this to test on a phone **and** a desktop browser **at the same
  time**, both hitting the same backend. Docker is the only prerequisite.
- **`build-apk.sh`** — a standalone APK (assets bundled in, no dev server needed at
  runtime). Use this for a demo/test build that doesn't need anything else running.
- **Android Studio** — full IDE, useful if you want to drive builds/debugging from a
  GUI, or use the emulator (the two scripts above only support physical devices).

## Prerequisites

| | Docker paths (`dev-phone.sh` / `build-apk.sh`) | Android Studio path |
|---|---|---|
| Build tooling | Docker | Android Studio (bundles JDK + SDK) |
| Install on device | done by the script (containerized `adb`) | included in Android Studio |
| Emulator | not supported — physical device only | supported |

## Path A — `dev-phone.sh` (phone + desktop, at the same time)

```bash
./app/android-docker/dev-phone.sh
```

Connect the phone by USB first (debugging enabled, "Allow USB debugging?" accepted
when prompted). The script will:

1. Detect your machine's LAN IP and ask you to confirm it
2. Write it into `app/.env` and `serv/.env` (both gitignored — nothing to commit,
   nothing to revert)
3. Start the backend (`docker compose up -d db backend`)
4. Start Vite in a container, reachable on the LAN (`--network host`, port 5173) —
   **Linux only**, see below
5. Build an APK whose WebView points at that Vite server instead of bundling assets
6. Install it on the phone and launch it

Result: the phone (live-reload app) and your desktop browser at `localhost:5173` are
both talking to the same backend — same accounts, same rooms, changes on one show up
on the other.

**Why live-reload and not a true standalone APK for this path:** a standalone APK's
WebView origin (`https://localhost` by Capacitor's default) is cross-site from the
backend (`http://<lan-ip>:4000`), and the auth cookies are `SameSite=Strict` — the
browser won't send them, so login would silently stop working past the first request.
Routing through Vite makes the WebView's origin `http://<lan-ip>:5173`, which is
same-site with the backend (same host, different port), so cookies work normally.
Trade-off: the backend and Vite need to keep running while you use the app this way.

**Linux only, by design:** `--network host` for the Vite container is a Linux
networking mode; it doesn't work the same way through Docker Desktop on macOS/Windows.
If you're developing this script itself on macOS, the IP-detection and `.env`-writing
steps (1–2 above) still run fine standalone — only steps 4 onward need the real Linux
target.

## Path B — `build-apk.sh` (standalone APK)

```bash
./app/android-docker/build-apk.sh
```

Builds the `music-room-android-build` image (cached after the first run), then inside
the container: `bun install` → `bun run build` → `bunx cap sync android` →
`./gradlew assembleDebug`, against your actual working copy of the repo. Since
`DEV_HOST_IP` isn't set for this path, `capacitor.config.ts` emits no `server` block —
assets are bundled, no dev server needed to run the app.

Output: `app/android/app/build/outputs/apk/debug/app-debug.apk`

Install on a connected device:

```bash
adb devices                 # confirm the phone shows up as "device", not "unauthorized"
adb install -r app/android/app/build/outputs/apk/debug/app-debug.apk
```

Note the auth caveat above still applies to this standalone build — it wasn't fixed
here, just not needed for `dev-phone.sh`'s live-reload path. A standalone build will
have the same cross-site cookie problem the moment it tries to log in against a LAN
backend. Revisit `androidScheme`/`hostname` alignment in `capacitor.config.ts` if a
truly offline-capable standalone build becomes a requirement.

Launch from the terminal instead of tapping the icon:

```bash
adb shell monkey -p com.musicroom.app -c android.intent.category.LAUNCHER 1
```

## Path C — Android Studio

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

## How the network configuration works

`app/capacitor.config.ts` reads `DEV_HOST_IP` from the environment: set → emits a
`server.url` pointing Vite there; unset → no `server` block (standalone). This file
never needs manual editing — `dev-phone.sh` sets the variable for its own build,
`build-apk.sh` doesn't set it at all.

`serv/backend/src/index.ts`'s CORS origins list is `["http://localhost:5173",
...(APP_URL ? [APP_URL] : []), "https://example.com"]` — `localhost:5173` is always
allowed (so desktop testing never breaks), and `APP_URL` (from `serv/.env`, already
wired into the backend container by `docker-compose.yml`) is *added*, not swapped in —
that's what lets the phone and desktop hit the backend at the same time.

If you need to do any of this by hand (not via `dev-phone.sh`) — e.g. testing the
standalone APK path against a LAN backend, or setting up live-reload manually:

| File | Variable | Value |
|---|---|---|
| `app/.env` | `VITE_API_URL` | `http://<your-lan-ip>:4000` |
| `serv/.env` | `APP_URL` | `http://<your-lan-ip>:5173` |
| `serv/.env` | `GOOGLE_REDIRECT_URI` | `http://<your-lan-ip>:4000/oauth/google/callback` |
| `serv/.env` | `GOOGLE_FRONTEND_REDIRECT_URI` | `http://<your-lan-ip>:5173/home` |
| shell, when building | `DEV_HOST_IP` | `<your-lan-ip>` (live-reload builds only) |

Find your LAN IP with `ip route get 1.1.1.1` (Linux) or `ipconfig getifaddr en0`
(macOS).

After editing `serv/.env`, **`docker compose up -d backend`** — not `restart`.
`restart` reuses the container's already-baked-in environment from the last `up` and
will *not* pick up the new value; `up -d` re-reads the `.env` file and recreates the
container with it.

**Also required, one-time per new IP, and only doable by a human:** add
`http://<your-lan-ip>:4000/oauth/google/callback` to **Authorized redirect URIs** in the
Google Cloud Console for this OAuth client
(https://console.cloud.google.com/apis/credentials). You can keep the `localhost` entry
registered too — Google allows multiple. If you use Spotify login as well,
`SPOTIFY_REDIRECT_URI` in `serv/.env` needs the same treatment, registered on the
[Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

## Troubleshooting

- **`docker compose restart` doesn't pick up a `.env` change** — see above, use
  `docker compose up -d backend` instead. This bit us once already.
- **`config 2.xml` / stray duplicate resource files** — Android resource filenames can't
  contain spaces (macOS Finder appends " 2" to duplicated files). If a build fails on an
  invalid resource filename, delete the stray copy and `git rm` it if tracked.
- **On Apple Silicon Macs**: AAPT2 (Android's resource compiler, x86_64-only on Linux)
  can fail under Docker Desktop's Rosetta emulation (`rosetta error` /
  `AAPT2 ... Daemon startup failed`). Add `--platform linux/amd64` to the `docker build`
  / `docker run` calls to force full QEMU emulation instead — slower, but works. Not an
  issue on native x86_64 Linux (e.g. Fedora), which is `dev-phone.sh`'s actual target.
- **`adb devices` shows `unauthorized`** — the ADB daemon restarted and needs
  re-confirmation. Check the phone screen for the "Allow USB debugging?" popup.
  `dev-phone.sh` persists ADB's key in a named volume (`music-room-adb-keys`)
  specifically so this only happens once, not on every run.
- **`dev-phone.sh`'s install step can't see the phone** — USB passthrough
  (`--device=/dev/bus/usb`) needs the container to actually see the USB bus; if the
  host already has an `adb` server running outside Docker, stop it first
  (`adb kill-server`) to avoid the two fighting over the device.
- **Gradle toolchain errors mentioning a specific `languageVersion`** — a Capacitor
  plugin requires a newer JDK than the image/IDE has. `@capacitor/geolocation` needs
  JDK 21 (already reflected in `Dockerfile`'s base image).
