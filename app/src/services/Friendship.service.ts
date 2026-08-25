import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';
import { createAuthedEventSource } from './eventSource';

export type FriendshipStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface FriendshipUser {
  id: string;
  name: string | null;
  email: string;
}

export interface Friendship {
  id: number;
  requesterId: string;
  addresseeId: string;
  status: FriendshipStatus;
  createdAt: string;
  updatedAt: string;
  requester: FriendshipUser;
  addressee: FriendshipUser;
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const res = await apiFetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json() as { error?: string };
    throw new Error(body.error ?? 'Request failed');
  }
  return res.json() as Promise<T>;
};

export async function sendFriendRequest(addresseeId: string): Promise<Friendship> {
  return request<Friendship>('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ addresseeId }),
  });
}

export async function listFriendships(): Promise<{ friendships: Friendship[] }> {
  return request<{ friendships: Friendship[] }>('/api/friends');
}

export async function respondFriendRequest(id: number, accept: boolean): Promise<Friendship> {
  return request<Friendship>(`/api/friends/${id}/respond`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });
}

export async function removeFriendship(id: number): Promise<Friendship> {
  return request<Friendship>(`/api/friends/${id}`, {
    method: 'DELETE',
  });
}

export type FriendshipStreamEvent =
  | { type: 'request'; friendship: Friendship }
  | { type: 'response'; friendship: Friendship }
  | { type: 'removed'; friendship: Friendship };

export function openFriendshipStream(onEvent: (data: FriendshipStreamEvent) => void): () => void {
  const url = `${API_BASE_URL}/api/friends/stream`;
  const source = createAuthedEventSource(url);
  source.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data as string) as FriendshipStreamEvent);
    } catch {
      // ignore malformed events
    }
  };
  return () => source.close();
}
