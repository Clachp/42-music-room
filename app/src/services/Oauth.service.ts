import type { SpotifyOauthConfiguration } from '@dto';

const API_BASE_URL = 'http://localhost:4000';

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
