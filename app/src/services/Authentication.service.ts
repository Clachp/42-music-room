import { Capacitor } from '@capacitor/core';
import type { AuthUser } from '@dto';
import { API_BASE_URL, type LoginPayload, type SignupPayload } from './types';
import { apiFetch } from './apiFetch';
import { clearStoredAuthSession, readStoredAuthSession } from '@/shared/authSessionStorage';

const GOOGLE_OAUTH_CALLBACK_URL = 'musicroom://oauth-callback';

type AuthErrorBody = { error?: string; errors?: Record<string, string[]> };

// Normalizes the backend's two error shapes: ApiError responses (`{ error: string }`)
// and zod validation responses from bodyMiddleware (`{ errors: Record<string, string[]> }`).
function toAuthResult<T>(status: number, ok: boolean, body: T | AuthErrorBody): T | { error: string } {
  if (ok) return body as T;
  const errorBody = body as AuthErrorBody;
  if (typeof errorBody.error === 'string') return { error: errorBody.error };
  if (errorBody.errors) return { error: Object.values(errorBody.errors).flat().join(', ') };
  return { error: `Error ${status}` };
}

export async function loginUser(data: LoginPayload): Promise<AuthUser | { error: string }> {
  const res = await fetch(`${API_BASE_URL}/api/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return toAuthResult<AuthUser>(res.status, res.ok, await res.json());
}

export async function signupUser(data: SignupPayload): Promise<{ message : string, status: number} | { error: string }> {
  const res = await fetch(`${API_BASE_URL}/api/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  return await res.json();
}

export async function activateUser(token: string): Promise<{ message: string } | { error: string }> {
  const res = await fetch(`${API_BASE_URL}/api/activate`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });
  return toAuthResult<{ message: string }>(res.status, res.ok, await res.json());
}

export async function getMe(): Promise<AuthUser | null> {
  const res = await apiFetch(`${API_BASE_URL}/api/me`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function logoutUser() {
  // apiFetch attaches the native Authorization: Bearer <accessToken> header
  // needed to pass authMiddleware; the refresh token (to revoke server-side)
  // rides separately so it doesn't collide with that header.
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (Capacitor.isNativePlatform()) {
    const session = readStoredAuthSession();
    if (session) headers['X-Refresh-Token'] = session.refreshToken;
  }

  return apiFetch(`${API_BASE_URL}/api/logout`, { method: 'POST', headers })
    .then(res => res.json())
    .finally(() => clearStoredAuthSession());
}

  export function buildGoogleOauthUrl(redirectPath = '/home') {
  const base = import.meta.env.BASE_URL;
  // On native, the WebView can't receive the HttpOnly session cookies the
  // web flow relies on, so the backend needs to hand the app its own
  // custom-scheme deep link instead of an http(s) URL - same pattern as
  // buildSpotifyOauthLoginUrl / SpotifyOauthSettings.tsx's handleConnect.
  const redirectTo = Capacitor.isNativePlatform()
    ? GOOGLE_OAUTH_CALLBACK_URL
    : new URL(`${base}${redirectPath.replace(/^\//, '')}`, window.location.origin).toString();
  const params = new URLSearchParams({ redirectTo });

  return `${API_BASE_URL}/oauth/google/login?${params.toString()}`;
}


export async function sendPasswordResetEmail(data: { email: string }) {
  return fetch(`${API_BASE_URL}/api/forgot`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function resetPassword(data: { password: string; resetToken: string }) {
  return fetch(`${API_BASE_URL}/api/reset`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

