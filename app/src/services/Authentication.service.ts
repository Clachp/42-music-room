import type { AuthUser } from '@dto';
import { API_BASE_URL, type LoginPayload, type SignupPayload } from './types';
import { apiFetch } from './apiFetch';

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
  return apiFetch(`${API_BASE_URL}/api/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  }).then(res => res.json());
}

export function buildGoogleOauthUrl(redirectPath = 'home') {
  const base = import.meta.env.BASE_URL;
  const redirectTo = new URL(`${base}${redirectPath.replace(/^\//, '')}`, window.location.origin).toString();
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

