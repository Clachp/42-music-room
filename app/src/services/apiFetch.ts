import { API_BASE_URL } from './types';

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

let refreshing: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch(`${API_BASE_URL}/api/refresh`, {
      method: 'POST',
      credentials: 'include',
    }).then(res => res.ok).finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, { ...init, credentials: 'include' });
  if (res.status !== 401) return res;

  const refreshed = await refreshAccessToken();
  if (!refreshed) return res;

  return fetch(input, { ...init, credentials: 'include' });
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
