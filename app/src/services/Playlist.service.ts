import { API_BASE_URL } from './types';
import { apiFetch, RequestError } from './apiFetch';
import type { SpotifyAlbumSummary, SpotifyArtistSummary, SpotifyTrackSummary } from '@dto';

export type SpotifySearchType = 'artist' | 'album' | 'track';

export type PlaylistRole = 'VIEWER' | 'EDITOR';

export interface PlaylistUser {
  id: string;
  name: string | null;
  email: string;
}

export interface PlaylistMember {
  id: number;
  userId: string;
  playlistId: number;
  role: PlaylistRole;
  user: PlaylistUser;
}

export interface Playlist {
  id: number;
  name: string;
  spotifyPlaylistId: string;
  isPublic: boolean;
  createdAt: string;
  ownerId: string;
  owner: PlaylistUser;
  members: PlaylistMember[];
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await apiFetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json() as { error?: string; code?: string };
    throw new RequestError(body.error ?? 'Request failed', body.code);
  }
  return res.json() as Promise<T>;
};

export async function createPlaylist(name: string, isPublic: boolean): Promise<Playlist> {
  return request<Playlist>('/playlist', {
    method: 'POST',
    body: JSON.stringify({ name, isPublic }),
  });
}

export async function listPlaylists(): Promise<{ playlists: Playlist[] }> {
  return request<{ playlists: Playlist[] }>('/playlists');
}

export async function getPlaylist(id: number): Promise<Playlist> {
  return request<Playlist>(`/playlist/${id}`);
}

export async function updatePlaylist(
  id: number,
  data: { name?: string; isPublic?: boolean }
): Promise<Playlist> {
  return request<Playlist>(`/playlist/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deletePlaylist(id: number): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/playlist/${id}`, { method: 'DELETE' });
}

export async function joinPlaylist(id: number): Promise<PlaylistMember> {
  return request<PlaylistMember>(`/playlist/${id}/join`, { method: 'POST' });
}

export async function leavePlaylist(id: number): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/playlist/${id}/leave`, { method: 'DELETE' });
}

export async function addPlaylistMember(
  id: number,
  userId: string,
  role: PlaylistRole = 'VIEWER'
): Promise<PlaylistMember> {
  return request<PlaylistMember>(`/playlist/${id}/members`, {
    method: 'POST',
    body: JSON.stringify({ userId, role }),
  });
}

export async function removePlaylistMember(id: number, userId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/playlist/${id}/members/${userId}`, { method: 'DELETE' });
}

export async function updatePlaylistMemberRole(
  id: number,
  userId: string,
  role: PlaylistRole
): Promise<PlaylistMember> {
  return request<PlaylistMember>(`/playlist/${id}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export interface SpotifyTrackResult {
  id: string;
  uri: string;
  name: string;
  artists: { name: string }[];
  album: { name: string };
}

export interface SpotifySearchResponse {
  albums?: { items: SpotifyAlbumSummary[] };
  artists?: { items: SpotifyArtistSummary[] };
  tracks?: { items: SpotifyTrackSummary[] };
}

export interface PlaylistTrackItem {
  added_at?: string;
  item: SpotifyTrackResult | null;
}

export interface PlaylistTracksResponse {
  items: PlaylistTrackItem[];
}

export async function getPlaylistTracks(id: number): Promise<PlaylistTracksResponse> {
  return request<PlaylistTracksResponse>(`/playlist/${id}/tracks`);
}

export async function searchPlaylistTracks(
  id: number,
  query: string,
  types: SpotifySearchType[] = ['track'],
  limit: number = 10
): Promise<SpotifySearchResponse> {
  const params = new URLSearchParams({
    query,
    types: types.join(','),
    limit: String(limit),
  });

  return request<SpotifySearchResponse>(`/playlist/${id}/tracks/search?${params.toString()}`);
}

export async function getPlaylistAlbumTracks(id: number, albumId: string): Promise<{ items: SpotifyTrackSummary[] }> {
  return request<{ items: SpotifyTrackSummary[] }>(
    `/playlist/${id}/tracks/albums/${encodeURIComponent(albumId)}`
  );
}

export async function addTrackToPlaylist(id: number, uri: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/playlist/${id}/tracks`, {
    method: 'POST',
    body: JSON.stringify({ uri }),
  });
}

export async function removeTrackFromPlaylist(id: number, uri: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/playlist/${id}/tracks`, {
    method: 'DELETE',
    body: JSON.stringify({ uri }),
  });
}

export type PlaylistStreamEvent =
  | { type: 'playlist_updated' }
  | { type: 'playlist_deleted' }
  | { type: 'members_updated' }
  | { type: 'tracks_updated' };

export function openPlaylistStream(
  id: number,
  onEvent: (event: PlaylistStreamEvent) => void
): () => void {
  const url = `${API_BASE_URL}/playlist/${id}/stream`;
  const source = new EventSource(url, { withCredentials: true });
  source.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data as string) as PlaylistStreamEvent);
    } catch {
      // ignore malformed events
    }
  };
  return () => source.close();
}
