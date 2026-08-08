import type { SpotifyOauthConfiguration } from '@dto';
import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';

export async function getSpotifyOauthConfiguration(): Promise<SpotifyOauthConfiguration> {
  const response = await fetch(`${API_BASE_URL}/oauth/spotify/config`);

  if (!response.ok) {
    throw new Error('Failed to load Spotify OAuth configuration.');
  }

  return response.json() as Promise<SpotifyOauthConfiguration>;
}

export function buildSpotifyOauthLoginUrl(redirectTo: string) {
  return `${API_BASE_URL}/oauth/spotify/login?redirectTo=${encodeURIComponent(redirectTo)}`;
}

export async function disconnectSpotifyAccount(): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/oauth/spotify/disconnect`, { method: 'POST' });

  if (!response.ok) {
    throw new Error('Failed to disconnect Spotify account.');
  }
}
