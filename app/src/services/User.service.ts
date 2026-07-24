import { API_BASE_URL } from "./types";
import { type UpdatePayload } from "./types";

export type UserSummary = { id: string; name: string | null; email: string };

export async function getUsers(): Promise<UserSummary[]> {
  const res = await fetch(`${API_BASE_URL}/api/users`, {
    method: 'GET',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error('Failed to fetch users');
  return res.json();
}

export async function updateUser(data: UpdatePayload, userId: string) {
  return fetch(`${API_BASE_URL}/api/user/${userId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function deleteUser(userId: string) {
  const res = await fetch(`${API_BASE_URL}/api/user/${userId}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
   if (!res.ok) throw new Error('Delete failed');
   return res.json();
}
