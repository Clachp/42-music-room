import { API_BASE_URL } from "./types";
import { type SignupPayload } from "./types";

// router.put("/api/user/:id", withAuth(UserHandler.updateUser));
// router.delete("/api/user/:id", withAuth(UserHandler.deleteUser));

export async function updateUser(data: SignupPayload, userId: string) {
  return fetch(`${API_BASE_URL}/api/user/${userId}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).then(res => res.json());
}

export async function deleteUser(userId: string) {
  return fetch(`${API_BASE_URL}/api/user/${userId}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    // body: JSON.stringify(data)
  }).then(res => res.json());
}
