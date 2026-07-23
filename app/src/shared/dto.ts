export type QueueVoteStatus = "upvote" | "downvote";

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
};

export type RoomSummary = {
  id: number;
  name: string;
  isPublic?: boolean;
  owner?: {
    id: number;
    name?: string | null;
    email?: string;
  };
};

export type CreateRoomRequest = {
  isPublic?: boolean;
  name: string;
  ownerId: string;
  spotifySession: SpotifySession;
};

export type OwnedRoomResponse = {
  ownerId: string | null;
  roomId: number | null;
  name: string | null;
  queue: RoomQueueItem[];
};

export type RoomQueueItem = {
  id: number;
  upvote: number;
  downvote: number;
  userVote: QueueVoteStatus | null;
  position: number;
  roomId: number;
  trackId: number;
  track: {
    id: number;
    name: string;
    artist: string;
    album: string;
    path: string;
  };
};

export type SpotifyOauthConfiguration = {
  isConfigured: boolean;
  provider: "spotify";
  redirectUri: string;
  scopes: string[];
};

export type SpotifySession = {
  accessToken: string;
  email?: string;
  expiresAt: number;
  expiresIn: number;
  refreshToken?: string;
  scope: string;
  tokenType: string;
  user: string;
};

export type SpotifyImage = {
  url: string;
};

export type SpotifyArtistSummary = {
  id: string;
  images: SpotifyImage[];
  name: string;
};

export type SpotifyAlbumSummary = {
  artists: SpotifyArtistSummary[];
  id: string;
  images: SpotifyImage[];
  name: string;
};

export type SpotifyTrackSummary = {
  album: SpotifyAlbumSummary;
  artists: SpotifyArtistSummary[];
  external_urls?: {
    spotify?: string;
  };
  id: string;
  name: string;
  uri: string;
};

export type SpotifyPlaybackTrack = {
  album: {
    duration_ms?: number;
    images: SpotifyImage[];
    name: string;
  };
  artists: Array<{
    name: string;
  }>;
  duration_ms?: number;
  external_urls?: {
    spotify?: string;
  };
  name: string;
  uri: string;
};

export type SpotifyCurrentlyPlayingResponse = {
  is_playing?: boolean;
  item: SpotifyPlaybackTrack | null;
  progress_ms?: number;
  device?: {
    volume_percent: number;
  } | null;
};

export type SpotifySearchResults = {
  albums: SpotifyAlbumSummary[];
  artists: SpotifyArtistSummary[];
  tracks: SpotifyTrackSummary[];
};

export type QueueTrackRequest = {
  roomId: number;
  track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  };
  userId: string;
};

export type RoomSpotifyRequest = {
  roomId: number;
  userId: string;
};

export type SpotifyPlaybackPlayRequest = RoomSpotifyRequest & {
  positionMs?: number;
  uris?: string[];
};

export type QueueVoteRequest = {
  queueItemId: number;
  userId: string;
  voteStatus: QueueVoteStatus;
};

export type QueueRemoveRequest = {
  queueItemId: number;
  userId: string;
};

export type RoomPlaybackTrack = {
  album: string;
  artist: string;
  name: string;
  path: string;
};

export type RoomPlaybackResponse = {
  currentTrack: RoomPlaybackTrack | null;
  hasCustomQueue: boolean;
  upcomingTracks: RoomPlaybackTrack[];
};

export type RoomLiveState = {
  name: string | null;
  ownerId: string | null;
  isPublic: boolean | null;
  queue: RoomQueueItem[];
  roomId: number | null;
  roomPlayback: RoomPlaybackResponse | null;
  spotifyPlayback: SpotifyCurrentlyPlayingResponse | null;
};
