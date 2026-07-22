import { RoomService } from "./RoomService.js";

type SpotifySearchType = "album" | "artist" | "track";

type RoomSpotifyContext = {
  roomId: number;
  userId: string;
};

type SpotifyPlayerPlayInput = RoomSpotifyContext & {
  positionMs?: number;
  uris?: string[];
};

const SPOTIFY_API_BASE_URL = "https://api.spotify.com/v1";

type SpotifyDeviceSummary = {
  id?: string | null;
  is_active?: boolean;
  is_restricted?: boolean;
};

const buildSpotifyHeaders = (accessToken: string, init?: RequestInit["headers"]) => {
  const headers = new Headers(init);
  headers.set("Authorization", `Bearer ${accessToken}`);
  return headers;
};

const readSpotifyResponse = async <T,>(response: Response) => {
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Spotify request failed.");
  }

  if (response.status === 204) {
    return null as T;
  }

  return response.json() as Promise<T>;
};

export class SpotifyService {
  private static async fetchRoomSpotify(
    { roomId, userId }: RoomSpotifyContext,
    path: string,
    init?: RequestInit
  ) {
    const credentials = await RoomService.getRoomSpotifyCredentials(roomId, userId);

    if (!credentials) {
      throw new Error("Room not found or access denied.");
    }

    return await fetch(`${SPOTIFY_API_BASE_URL}${path}`, {
      ...init,
      headers: buildSpotifyHeaders(credentials.accessToken, init?.headers)
    });
  }

  static async search(
    context: RoomSpotifyContext,
    query: string,
    types: SpotifySearchType[],
    limit: number
  ) {
    const params = new URLSearchParams({
      q: query,
      type: types.join(","),
      market: "US",
      limit: String(limit)
    });

    const response = await this.fetchRoomSpotify(context, `/search?${params.toString()}`);
    return readSpotifyResponse(response);
  }

  static async getAlbumTracks(context: RoomSpotifyContext, albumId: string, limit = 50) {
    const params = new URLSearchParams({
      limit: String(limit)
    });

    const response = await this.fetchRoomSpotify(
      context,
      `/albums/${encodeURIComponent(albumId)}/tracks?${params.toString()}`
    );

    return readSpotifyResponse(response);
  }

  static async getCurrentlyPlaying(context: RoomSpotifyContext) {
    const response = await this.fetchRoomSpotify(context, "/me/player");

    if (response.status === 204) {
      return {
        is_playing: false,
        item: null,
        progress_ms: 0
      };
    }

    return readSpotifyResponse(response);
  }

  private static async getPlayableDeviceId(context: RoomSpotifyContext) {
    const response = await this.fetchRoomSpotify(context, "/me/player/devices");

    if (!response.ok) {
      return null;
    }

    const data = await response.json() as { devices?: SpotifyDeviceSummary[] };
    const devices = data.devices ?? [];
    const device = devices.find((item) => item.is_active && !item.is_restricted)
      ?? devices.find((item) => !item.is_restricted);

    return device?.id ?? null;
  }

  static async getVolume(context: RoomSpotifyContext): Promise<number | null> {
    const response = await this.fetchRoomSpotify(context, "/me/player");
    if (response.status === 204) return null;
    const data = await response.json() as { device?: { volume_percent?: number } };
    return data?.device?.volume_percent ?? null;
  }

  static async setVolume(context: RoomSpotifyContext, volumePercent: number) {
    const clamped = Math.max(0, Math.min(100, Math.round(volumePercent)));
    const response = await this.fetchRoomSpotify(
      context,
      `/me/player/volume?volume_percent=${clamped}`,
      { method: "PUT" }
    );

    if (!response.ok && response.status !== 204) {
      const errorText = await response.text();
      throw new Error(errorText || "Unable to set volume.");
    }
  }

  static async play({ roomId, userId, positionMs, uris }: SpotifyPlayerPlayInput) {
    const deviceId = await this.getPlayableDeviceId({ roomId, userId }).catch(() => null);
    const path = deviceId
      ? `/me/player/play?device_id=${encodeURIComponent(deviceId)}`
      : "/me/player/play";

    const response = await this.fetchRoomSpotify(
      { roomId, userId },
      path,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body:
          uris || typeof positionMs === "number"
            ? JSON.stringify({
                ...(typeof positionMs === "number" ? { position_ms: positionMs } : {}),
                ...(uris ? { uris } : {})
              })
            : undefined
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "Unable to update Spotify playback.");
    }
  }

  static async pause(context: RoomSpotifyContext) {
    const response = await this.fetchRoomSpotify(context, "/me/player/pause", {
      method: "PUT"
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "Unable to pause Spotify playback.");
    }
  }

  static async next(context: RoomSpotifyContext) {
    const response = await this.fetchRoomSpotify(context, "/me/player/next", {
      method: "POST"
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(errorText || "Unable to skip Spotify playback.");
    }
  }
}
