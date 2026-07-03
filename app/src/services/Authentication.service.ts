import { API_BASE_URL } from "./types";
import { type SignupPayload, LoginPayload } from "./types";


export async function loginUser(data: LoginPayload) {
  return fetch(`${API_BASE_URL}/api/login`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function signupUser(data: SignupPayload) {
  return fetch(`${API_BASE_URL}/api/signup`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function getMe() {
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

