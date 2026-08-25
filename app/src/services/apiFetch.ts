import { Capacitor } from '@capacitor/core';
import { API_BASE_URL } from './types';
import { clearStoredAuthSession, readStoredAuthSession, updateStoredAccessToken } from '@/shared/authSessionStorage';

export class RequestError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

export const SPOTIFY_NOT_CONNECTED_CODE = 'SPOTIFY_NOT_CONNECTED';

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof RequestError && error.code === SPOTIFY_NOT_CONNECTED_CODE) {
    return "You're not connected to your Spotify account. Connect it in your settings and try again.";
  }
  return error instanceof Error ? error.message : fallback;
}

// Web sessions ride on the HttpOnly accessToken cookie. Native (Capacitor)
// sessions live in a cross-site WebView that never receives that cookie, so
// they're authenticated with a Bearer token stored client-side instead.
function withAuthHeader(init: RequestInit): RequestInit {
  if (!Capacitor.isNativePlatform()) return init;

  const session = readStoredAuthSession();
  if (!session) return init;

  return { ...init, headers: { ...init.headers, Authorization: `Bearer ${session.accessToken}` } };
}

let refreshing: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (Capacitor.isNativePlatform()) {
        const session = readStoredAuthSession();
        if (!session) return false;

        const res = await fetch(`${API_BASE_URL}/api/refresh`, {
          method: 'POST',
          headers: { 'X-Refresh-Token': session.refreshToken },
        });
        if (!res.ok) {
          clearStoredAuthSession();
          return false;
        }

        const { accessToken, expiresIn } = await res.json() as { accessToken: string; expiresIn: number };
        updateStoredAccessToken(accessToken, expiresIn);
        return true;
      }

      const res = await fetch(`${API_BASE_URL}/api/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      return res.ok;
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, withAuthHeader({ ...init, credentials: 'include' }));
  if (res.status !== 401) return res;

  const refreshed = await refreshAccessToken();
  if (!refreshed) return res;

  return fetch(input, withAuthHeader({ ...init, credentials: 'include' }));
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json() as { error?: string; code?: string };
    throw new RequestError(body.error ?? 'Request failed', body.code);
  }
  return res.json() as Promise<T>;
}
