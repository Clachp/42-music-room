import { API_BASE_URL } from './types';
import { apiFetch, RequestError } from './apiFetch';
import type { UpdateProfileInput } from '@shared/validations/profile.schema';

export type ProfileFieldVisibility = 'PUBLIC' | 'FRIENDS_ONLY';

export interface ProfileRoomSummary {
  id: number;
  name: string;
}

export interface ProfilePlaylistSummary {
  id: number;
  name: string;
}

export interface ProfileFriendSummary {
  id: string;
  name: string | null;
}

export interface Profile {
  id: string;
  name: string | null;
  email: string;
  isSelf: boolean;
  isFriend: boolean;

  location: string | null;
  locationVisibility: ProfileFieldVisibility;

  musicPreferences: string[];
  musicPreferencesVisibility: ProfileFieldVisibility;

  room: ProfileRoomSummary | null;
  roomVisibility: ProfileFieldVisibility;

  playlists: ProfilePlaylistSummary[];
  playlistsVisibility: ProfileFieldVisibility;

  friends: ProfileFriendSummary[];
  friendsVisibility: ProfileFieldVisibility;
}

export type UpdateProfilePayload = UpdateProfileInput;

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

export async function getProfile(userId: string): Promise<Profile> {
  return request<Profile>(`/api/users/${userId}/profile`);
}

export async function updateProfile(userId: string, data: UpdateProfilePayload): Promise<Profile> {
  return request<Profile>(`/api/users/${userId}/profile`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function getTopArtists(): Promise<{ genres: string[] }> {
  return request<{ genres: string[] }>('/api/spotify/top-artists');
}
