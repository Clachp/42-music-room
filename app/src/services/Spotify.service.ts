import type {
  SpotifyAlbumSummary,
  SpotifyArtistSummary,
  RoomSpotifyRequest,
  SpotifyCurrentlyPlayingResponse,
  SpotifyPlaybackPlayRequest,
  SpotifyTrackSummary
} from '@dto';
import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';

const readJson = async <T,>(response: Response, fallbackMessage: string): Promise<T> => {
  if (!response.ok) {
    throw new Error(fallbackMessage);
  }

  return response.json() as Promise<T>;
};

export async function searchSpotify(
  roomId: number,
  query: string,
  types: string[],
  limit: number
) {
  const params = new URLSearchParams({
    roomId: String(roomId),
    query,
    types: types.join(','),
    limit: String(limit)
  });

  const response = await apiFetch(`${API_BASE_URL}/spotify/search?${params.toString()}`);
  return readJson<{
    albums?: { items: SpotifyAlbumSummary[] };
    artists?: { items: SpotifyArtistSummary[] };
    tracks?: { items: SpotifyTrackSummary[] };
  }>(response, 'Spotify request failed.');
}

export async function getSpotifyAlbumTracks(roomId: number, albumId: string) {
  const params = new URLSearchParams({
    roomId: String(roomId)
  });

  const response = await apiFetch(
    `${API_BASE_URL}/spotify/albums/${encodeURIComponent(albumId)}/tracks?${params.toString()}`
  );

  return readJson<{
    items: SpotifyTrackSummary[];
  }>(response, 'Spotify request failed.');
}

export async function getSpotifyCurrentPlayback(
  roomId: number
): Promise<SpotifyCurrentlyPlayingResponse> {
  const params = new URLSearchParams({
    roomId: String(roomId)
  });

  const response = await apiFetch(`${API_BASE_URL}/spotify/playback/current?${params.toString()}`);
  return readJson(response, 'Unable to load the current Spotify track.');
}

export type SpotifyDevice = {
  id?: string;
  is_active?: boolean;
  is_restricted?: boolean;
  name?: string;
  type?: string;
  volume_percent?: number | null;
};

export async function getSpotifyUserDevices() {
  const response = await apiFetch(`${API_BASE_URL}/spotify/user-devices`);
  return readJson<{ devices: SpotifyDevice[] }>(response, 'Failed to fetch Spotify devices.');
}

const extractErrorMessage = async (response: Response, fallbackMessage: string): Promise<string> => {
  try {
    const body = (await response.json()) as { error?: string; message?: string };
    if (typeof body.error === 'string' && body.error) {
      return body.error;
    }
    if (typeof body.message === 'string' && body.message) {
      return body.message;
    }
  } catch {}
  return fallbackMessage;
};

export async function playSpotify(payload: SpotifyPlaybackPlayRequest): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/spotify/playback/play`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorMessage = await extractErrorMessage(response, 'Unable to update Spotify playback.');
    throw new Error(errorMessage);
  }
}

const postSpotifyPlaybackAction = async (endpoint: 'next' | 'pause', payload: RoomSpotifyRequest) => {
  const response = await apiFetch(`${API_BASE_URL}/spotify/playback/${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorMessage = await extractErrorMessage(response, 'Unable to update Spotify playback.');
    throw new Error(errorMessage);
  }
};

export async function pauseSpotify(payload: RoomSpotifyRequest): Promise<void> {
  return postSpotifyPlaybackAction('pause', payload);
}

export async function nextSpotify(payload: RoomSpotifyRequest): Promise<void> {
  return postSpotifyPlaybackAction('next', payload);
}

export async function setSpotifyVolume(
  payload: RoomSpotifyRequest & { volumePercent: number }
): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/spotify/playback/volume`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorMessage = await extractErrorMessage(response, 'Unable to set volume.');
    throw new Error(errorMessage);
  }
}
