const API_BASE_URL = 'http://localhost:4000';

type LoginPayload = { email: string; password: string };
type SignupPayload = { username: string; email: string; password: string; password_confirmation: string };

export async function loginUser(data: LoginPayload) {
  return fetch(`${API_BASE_URL}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function signupUser(data: SignupPayload) {
  return fetch(`${API_BASE_URL}/api/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}
