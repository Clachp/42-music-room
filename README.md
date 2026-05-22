# MUSIC ROOM

Francis
Hugo
Claire
Mathias

## Stack

Backend : Typescript / Prisma / PostgreSql

FrontEnd : TypeScript / React / Ionic

## Services

Music Streaming ?

Music Track Vote
Music Control Delegation
Music Playlist Editor
Login (classic and third party)
Offline mode (bonus) -> service worker ?

## API

### ROUTES

**Music Track Vote**

0. POST /room

    Creates a new room with the user as owner

1. GET /rooms

    Returns the list of public rooms and the private room the user has been invited to

2. GET /room

    Return the list of tracks that the user can vote for in a specific room (he also gets the vote count for each track)

3. POST /vote

    Post the vote of a user on a track of a room

4. POST /addTrack

5. POST /invite



**Music Control Delegation**

1. POST /delegation

    Invite a specific user to control a specific device on a user account

2. POST /delegationResponse

    Respond to the invitation and opens the socket if the response is accept

3. POST /shareControl 

4. SOCKETS (OU GERER DIRECTEMENT PAR L'API)

    - /songAction
        Queuing or Changing the song
    - /playerAction
        Pause/Play/Next/Start/Previous


**Music PlayListEditor**

1. POST /sharePlaylist

2. POST /inviteToEdit

3. POST /addToPlaylist

4. POST /removeFromPlaylist

5. SSE
    - /playlistUpdate
        Added or removed a song from the playlist

**LOGIN**

1. POST /signup

2. POST /login

3. POST /resetPassword


### DTOS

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

curl -X POST http://localhost:4000/api/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test2@example.com",
    "username": "testuser2",
    "password": "Securepassword123!",
    "password_confirmation": "Securepassword123!"
  }'