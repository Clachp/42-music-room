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

export type OwnedRoomResponse = {
  roomId: number | null;
  name: string | null;
  queue: unknown[];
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
  userId: number;
};
