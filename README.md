# MUSIC ROOM

A full-featured mobile app for listening to music together. Users join a virtual room where they can build a share playlist in real time. Powered with the Spotify API and SDK for jamming and collaborative playlist creation.

## Stack

Backend: TypeScript / Bun / Prisma / PostgreSQL

Frontend: TypeScript / React / Ionic

## Prerequisites

- [Bun](https://bun.com): `curl -fsSL https://bun.com/install | bash` then `source ~/.bashrc`
- Docker + Docker Compose (services `postgres`, `prisma_backend`, `apache_bench`, `app_ngrok`)

## Setup

### Backend (`serv/`)

1. Create `serv/.env` from `serv/.env-example` (see [Credentials](#credentials-servenv))
2. From `serv/backend`: `bun install` then `bunx prisma generate`
3. From `serv/`: `docker compose up --build`
4. Inside the `prisma_backend` container: `bunx prisma db push` (initial schema)

API on http://localhost:4000 (Swagger docs: `/docs`). After any change to `schema.prisma`, rerun `bunx prisma generate` (host) then `bunx prisma db push` (container).

### Frontend (`app/`)

1. `bun install`
2. `bun dev` or `bun dev --host` for an ngrok tunnel

In a production build, `app/.env.production` sets `VITE_API_URL` (the prefix for API calls to the deployed backend).

### Prisma Studio

From the `prisma_backend` container: `bun studio`, then access it at http://localhost:5555

### Load tests

Once the `apache_bench` container is running, from `serv/`:

```bash
bash loadtest/seed.sh      # creates test data
bash loadtest/rampup.sh    # runs the ramp-up load test
```

Results in `loadtest/results`.

### Stop and reset

```bash
docker compose down
docker system prune -af --volumes
```

## Credentials (`serv/.env`)

| Variable | Description |
|---|---|
| `POSTGRES_*` | Postgres credentials (`USER`/`PASSWORD`/`DB`) for the `postgres` container |
| `DATABASE_URL` | Prisma connection URL built from the `POSTGRES_*` values, pointing at the `postgres` container |
| `NODE_ENV` / `PORT` | Backend environment and listening port (4000) |
| `AUTH_SECRET(_EXPIRES_IN)` / `AUTH_REFRESH_SECRET(_EXPIRES_IN)` | JWT secrets and expirations for access/refresh tokens |
| `APP_URL` / `API_URL` | Public URLs of the frontend / API |
| `SPOTIFY_CLIENT_ID/SECRET` / `SPOTIFY_REDIRECT_URI` | Spotify OAuth ([dashboard](https://developer.spotify.com/dashboard)) |
| `GOOGLE_CLIENT_ID/SECRET` / `GOOGLE_REDIRECT_URI` / `GOOGLE_FRONTEND_REDIRECT_URI` / `GOOGLE_SCOPES` | Google OAuth ([console](https://console.cloud.google.com/)) |
| `SMTP_HOST/USER/PASS/FROM` | Email sending via [Resend](https://resend.com) (SMTP) |
| `NGROK_AUTHTOKEN` | [ngrok](https://ngrok.com) token: tunnel to the `app/` frontend (port 5173) for testing on a physical iPhone |

## Services

Music Track Vote

Music Control Delegation

Music Playlist Editor


## API

### ROUTES

**Music Track Vote**

1. POST /room

    Creates a new room with the user as owner

2. GET /rooms

    Returns the list of public rooms and the private rooms the user has been invited to

3. GET /room

    Returns the list of tracks the user can vote for in a specific room (including the vote count for each track)

4. POST /vote

    Casts a user's vote on a track in a room

5. POST /addTrack

6. POST /invite


**Music Control Delegation**

1. POST /delegation

    Invites a specific user to control a specific device on a user's account

2. POST /delegationResponse

    Responds to the invitation and opens the socket if the response is accepted

3. POST /shareControl

4. SOCKETS (OR HANDLE DIRECTLY VIA THE API)

    - /songAction
        Queuing or changing the song
    - /playerAction
        Pause/Play/Next/Start/Previous


**Music PlaylistEditor**

1. POST /sharePlaylist

2. POST /inviteToEdit

3. POST /addToPlaylist

4. POST /removeFromPlaylist

5. SSE
    - /playlistUpdate
        A song was added to or removed from the playlist

**LOGIN**

1. POST /signup

2. POST /login

3. POST /resetPassword


### DTOs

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
