export type QueueVoteStatus = "upvote" | "downvote";

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
};

export type RoomVotingMode = "EVERYONE" | "INVITED" | "PRESENT";

export type RoomSummary = {
  id: number;
  name: string;
  isPublic?: boolean;
  votingMode?: RoomVotingMode;
  eventLocation?: string | null;
  eventLatitude?: number | null;
  eventLongitude?: number | null;
  eventStartDate?: string | null;
  eventEndDate?: string | null;
  owner?: {
    id: number;
    name?: string | null;
    email?: string;
  };
};

export type CreateRoomRequest = {
  isPublic?: boolean;
  votingMode?: RoomVotingMode;
  eventLocation?: string | null;
  eventLatitude?: number | null;
  eventLongitude?: number | null;
  eventStartDate?: string | null;
  eventEndDate?: string | null;
  name: string;
  spotifySession: SpotifySession;
};

export type UpdateRoomSettingsRequest = {
  roomId: number;
  isPublic?: boolean;
  votingMode?: RoomVotingMode;
  eventLocation?: string | null;
  eventLatitude?: number | null;
  eventLongitude?: number | null;
  eventStartDate?: string | null;
  eventEndDate?: string | null;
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
};

export type RoomSpotifyRequest = {
  roomId: number;
};

export type SpotifyPlaybackPlayRequest = RoomSpotifyRequest & {
  positionMs?: number;
  uris?: string[];
};

export type QueueVoteRequest = {
  queueItemId: number;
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
  votingMode: RoomVotingMode | null;
  eventLocation: string | null;
  eventLatitude: number | null;
  eventLongitude: number | null;
  eventStartDate: string | null;
  eventEndDate: string | null;
  canVoteBase: boolean;
  voteIneligibleReason: string | null;
  queue: RoomQueueItem[];
  roomId: number | null;
  roomPlayback: RoomPlaybackResponse | null;
  spotifyPlayback: SpotifyCurrentlyPlayingResponse | null;
};
