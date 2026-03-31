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
