import { API_BASE_URL } from './types';
import { apiFetch } from './apiFetch';
import { createAuthedEventSource } from './eventSource';

export type DelegationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REVOKED';

export interface DelegationUser {
  id: string;
  name: string | null;
  email: string;
}

export interface DelegationRoom {
  id: number;
  name: string;
}

export type DelegationRole = 'COHOST' | 'GUEST';

export interface Delegation {
  id: number;
  ownerId: string;
  delegateId: string;
  roomId: number;
  role: DelegationRole;
  status: DelegationStatus;
  createdAt: string;
  owner: DelegationUser;
  delegate: DelegationUser;
  room: DelegationRoom;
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

export async function createDelegation(delegateId: string, roomId: number, role: DelegationRole = 'GUEST'): Promise<Delegation> {
  return request<Delegation>('/delegation', {
    method: 'POST',
    body: JSON.stringify({ delegateId, roomId, role }),
  });
}

export async function listDelegations(
  role?: 'owner' | 'delegate' | 'all',
  status?: string,
  roomId?: number
): Promise<{ delegations: Delegation[] }> {
  const params = new URLSearchParams();
  if (role) params.set('role', role);
  if (status) params.set('status', status);
  if (roomId) params.set('roomId', String(roomId));
  const query = params.toString();
  return request<{ delegations: Delegation[] }>(`/delegations${query ? `?${query}` : ''}`);
}

export async function getDelegation(id: number): Promise<Delegation> {
  return request<Delegation>(`/delegation/${id}`);
}

export async function respondDelegation(id: number, accept: boolean): Promise<Delegation> {
  return request<Delegation>(`/delegation/${id}/respond`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });
}

export async function revokeDelegation(id: number): Promise<Delegation> {
  return request<Delegation>(`/delegation/${id}/revoke`, { method: 'POST' });
}

export async function updateDelegationRole(id: number, role: DelegationRole): Promise<Delegation> {
  return request<Delegation>(`/delegation/${id}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function sendPlayerAction(
  id: number,
  action: 'play' | 'pause' | 'next',
  payload?: { positionMs?: number; uris?: string[] }
): Promise<{ playerState: unknown }> {
  return request<{ playerState: unknown }>(`/delegation/${id}/action`, {
    method: 'POST',
    body: JSON.stringify({ action, ...payload }),
  });
}

export function openDelegationStream(
  id: number,
  onEvent: (data: unknown) => void
): () => void {
  const url = `${API_BASE_URL}/delegation/${id}/stream`;
  const source = createAuthedEventSource(url);
  source.onmessage = (e) => {
    try {
      onEvent(JSON.parse(e.data as string));
    } catch {
      // ignore malformed events
    }
  };
  return () => source.close();
}
