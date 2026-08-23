import { request } from './apiFetch';
import type { AuthUser } from '@/shared/dto';
import type { UpdateBody } from '@shared/validations/auth.schema';

export type UserSummary = { id: string; name: string | null; email: string };

export async function getUsers(): Promise<UserSummary[]> {
  return request<UserSummary[]>('/api/users');
}

export async function updateUser(data: UpdateBody, userId: string): Promise<AuthUser> {
  return request<AuthUser>(`/api/user/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteUser(userId: string): Promise<{ message: string }> {
  return request<{ message: string }>(`/api/user/${userId}`, { method: 'DELETE' });
}
