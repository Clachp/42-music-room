# MUSIC ROOM

A full-featured mobile app for listening to music together. Users join a virtual room where they can build a shared playlist in real time. Powered with the Spotify API and SDK for jamming and collaborative playlist creation.

## Stack

- **Backend:** TypeScript / Bun / Prisma (`^7.9.1`) / PostgreSQL 16 (Docker Compose locally, Neon serverless PostgreSQL in cloud)
- **Frontend:** TypeScript / React / Ionic

## Prerequisites

- [Bun](https://bun.com): `curl -fsSL https://bun.com/install | bash` then `source ~/.bashrc`
- Docker + Docker Compose (services `db`, `backend`, `loadtest`, `ngrok`)

## Development Setup

### 1. Environment Configuration (`serv/.env`)

Create `serv/.env` from `serv/.env-example` (see [Credentials](#credentials-servenv)).

- Inside Docker (`prisma_backend`), `DATABASE_URL` points to the internal Postgres service (`@postgres:5432`).
- For host tools (such as Prisma Studio on macOS/Linux), port `5432:5432` is exposed on the `db` service in `serv/docker-compose.yml`.

### 2. Backend (`serv/`) — Local Development with Hot Reload

From `serv/`:

```bash
docker compose up -d --build
```

- `serv/docker-compose.yml` builds the image using `serv/` as build context (`dockerfile: backend/Dockerfile`) and overrides the startup command with `bun run dev` (`--watch`).
- On container startup, `entrypoint.sh` automatically runs `./node_modules/.bin/prisma migrate deploy` before starting the server.
- API is available on `http://localhost:4000` (Swagger UI: `http://localhost:4000/docs`).

To cleanly reset and reinstall packages inside the backend container (avoiding host/container `node_modules` permission conflicts):

```bash
docker exec -it prisma_backend bun run reload-packages
```

### 3. Prisma Migrations & Client Generation (`Prisma ^7.9.1`)

Always use the local `package.json` scripts (which invoke `./node_modules/.bin/prisma`) inside `prisma_backend` rather than `bunx prisma` or `prisma db push`:

```bash
# Create and apply a new versioned migration in development
docker exec -it prisma_backend bun run db:migrate:dev --name <migration_name>

# Regenerate the Prisma client (prisma/generated)
docker exec -it prisma_backend bun run db:generate

# Check migration status
docker exec -it prisma_backend bun run db:status
```

### 4. Database Inspection (Neon Console / Local Prisma Studio)

- **Cloud Database (Neon):** Inspect tables, schema, and run SQL queries directly in the [Neon Console](https://console.neon.tech). Use the **direct** (non-pooled) connection string (`postgresql://...?sslmode=require`, without `-pooler`) for Prisma migrations.
- **Local Docker Database (Prisma Studio):** Run Studio from your host machine (`serv/backend/`) by overriding `DATABASE_URL` with `localhost`:

```bash
cd serv/backend
DATABASE_URL="postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@localhost:5432/<POSTGRES_DB>?schema=public" bun run studio
```

Then open `http://localhost:5555` in your browser.

### 5. Frontend (`app/`)

1. `bun install`
2. `bun run dev` or `bun run dev --host` for an ngrok tunnel

In a production build, `app/.env.production` sets `VITE_API_URL` (the prefix for API calls to the deployed backend).

## Production Docker Build & Cloud Deployment (Azure)

### 1. Build and Test the Production Image Locally

From `serv/` (using `.` as build context so `@shared/*` resolves `./shared`):

```bash
cd serv
docker build -f backend/Dockerfile -t musicroom-api:prod .
```

To test the standalone production bundle (`dist/index.js`) against your local Docker PostgreSQL database without host volume mounts:

```bash
docker run --rm \
  --name musicroom_prod_test \
  --network serv_backend_net \
  --env-file .env \
  -p 4001:4000 \
  musicroom-api:prod
```

### 2. Cloud Deployment (Azure Container Apps + Neon PostgreSQL)

When deployed on **Azure Container Apps** (context path: `serv`, Dockerfile path: `serv/backend/Dockerfile`, target port: `4000`) without a command override, `entrypoint.sh` automatically applies pending Prisma migrations (`prisma migrate deploy`) using the `DATABASE_URL` secret and starts the compiled server (`bun run start` -> `bun dist/index.js`).

## Load Tests

Once the `apache_bench` container is running, from `serv/`:

```bash
bash loadtest/seed.sh      # creates test data
bash loadtest/rampup.sh    # runs the ramp-up load test
```

Results in `loadtest/results`.

## Stop and Reset

```bash
docker compose down
docker system prune -af --volumes
```

## Credentials (`serv/.env`)

| Variable | Description |
|---|---|
| `POSTGRES_*` | Postgres credentials (`USER`/`PASSWORD`/`DB`) for the `postgres` container |
| `DATABASE_URL` | Prisma connection URL (`postgresql://...`) pointing to `postgres:5432` locally or Neon in production |
| `NODE_ENV` / `PORT` | Backend environment (`development` / `production`) and listening port (`4000`) |
| `AUTH_SECRET(_EXPIRES_IN)` / `AUTH_REFRESH_SECRET(_EXPIRES_IN)` | JWT secrets and expirations for access/refresh tokens |
| `APP_URL` / `API_URL` | Public URLs of the frontend / API |
| `SPOTIFY_CLIENT_ID/SECRET` / `SPOTIFY_REDIRECT_URI` | Spotify OAuth ([dashboard](https://developer.spotify.com/dashboard)) |
| `GOOGLE_CLIENT_ID/SECRET` / `GOOGLE_REDIRECT_URI` / `GOOGLE_FRONTEND_REDIRECT_URI` / `GOOGLE_SCOPES` | Google OAuth ([console](https://console.cloud.google.com/)) |
| `SMTP_HOST/USER/PASS/FROM` | Email sending via [Resend](https://resend.com) (SMTP) |
| `NGROK_AUTHTOKEN` | [ngrok](https://ngrok.com) token: tunnel to the `app/` frontend (port `5173`) for testing on a physical iPhone |

## Services

- Music Track Vote
- Music Control Delegation
- Music Playlist Editor

## API

### ROUTES

**Music Track Vote**

1. `POST /room` — Creates a new room with the user as owner
2. `GET /rooms` — Returns the list of public rooms and the private rooms the user has been invited to
3. `GET /room` — Returns the list of tracks the user can vote for in a specific room (including the vote count for each track)
4. `POST /vote` — Casts a user's vote on a track in a room
5. `POST /addTrack`
6. `POST /invite`

**Music Control Delegation**

1. `POST /delegation` — Invites a specific user to control a specific device on a user's account
2. `POST /delegationResponse` — Responds to the invitation and opens the socket if the response is accepted
3. `POST /shareControl`
4. `SOCKETS` (or handle directly via the API):
   - `/songAction` — Queuing or changing the song
   - `/playerAction` — Pause/Play/Next/Start/Previous

**Music Playlist Editor**

1. `POST /sharePlaylist`
2. `POST /inviteToEdit`
3. `POST /addToPlaylist`
4. `POST /removeFromPlaylist`
5. `SSE` — `/playlistUpdate`: A song was added to or removed from the playlist

**LOGIN**

1. `POST /signup`
2. `POST /login`
3. `POST /resetPassword`

### DTOs

```ts
User {
    name: string
}

Track {
    name: string,
    artist: string,
    album: string,
    path: string
}

Room {
    name: string,
    queue: {
        track: Track,
        voteCount: number
    }[],
    owner: User,
    invitedUser: User[]
}

Playlist {
    state: 'SOLO' | 'PRIVATE' | 'PUBLIC',
    tracks: Track[],
    owner: User,
    invitedUsers: User[]
}
```