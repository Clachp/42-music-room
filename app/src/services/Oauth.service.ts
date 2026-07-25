import type { SpotifyOauthConfiguration } from '@dto';
import { API_BASE_URL } from './types';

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
