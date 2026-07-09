import type { AuthUser } from '@dto';
import { API_BASE_URL, type LoginPayload, type SignupPayload } from './types';


export async function loginUser(data: LoginPayload): Promise<AuthUser | { error: string }> {
  return fetch(`${API_BASE_URL}/api/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function signupUser(data: SignupPayload): Promise<AuthUser | { error: string }> {
  return fetch(`${API_BASE_URL}/api/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function getMe(): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE_URL}/api/me`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function logoutUser() {
  return fetch(`${API_BASE_URL}/api/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  }).then(res => res.json());
}

export function buildGoogleOauthUrl(redirectPath = '/home') {
  const redirectTo = new URL(redirectPath, window.location.origin).toString();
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

