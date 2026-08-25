import type { SpotifyOauthConfiguration } from '@dto';
import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';

export async function getSpotifyOauthConfiguration(): Promise<SpotifyOauthConfiguration> {
  const response = await apiFetch(`${API_BASE_URL}/oauth/spotify/config`);

  if (!response.ok) {
    throw new Error('Failed to load Spotify OAuth configuration.');
  }

  return response.json() as Promise<SpotifyOauthConfiguration>;
}

export function buildSpotifyOauthLoginUrl(redirectTo: string, appAccessToken?: string) {
  const params = new URLSearchParams({ redirectTo });
  // Connecting is a full-page navigation, so it can't carry an Authorization
  // header; on native (no session cookie either) the app's own access token
  // rides as a verified query param instead, so the backend can link the
  // fetched Spotify tokens to the right app user. See startSpotifyOauth /
  // getUserIdFromRequest on the backend.
  if (appAccessToken) params.set('token', appAccessToken);

  return `${API_BASE_URL}/oauth/spotify/login?${params.toString()}`;
}

export async function disconnectSpotifyAccount(): Promise<void> {
  const response = await apiFetch(`${API_BASE_URL}/oauth/spotify/disconnect`, { method: 'POST' });

  if (!response.ok) {
    throw new Error('Failed to disconnect Spotify account.');
  }
}

export async function verifySpotifyConnection(): Promise<boolean> {
  const response = await apiFetch(`${API_BASE_URL}/oauth/spotify/verify`);

  if (!response.ok) {
    return false;
  }

  const body = (await response.json()) as { connected?: boolean };
  return body.connected === true;
}
