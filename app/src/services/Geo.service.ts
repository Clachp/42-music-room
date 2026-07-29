import { API_BASE_URL } from './types';
import { apiFetch, RequestError } from './apiFetch';

export async function reverseGeocode(lat: number, lon: number): Promise<{ location: string }> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  const res = await apiFetch(`${API_BASE_URL}/api/geo/reverse?${params.toString()}`);

  if (!res.ok) {
    const body = await res.json() as { error?: string; code?: string };
    throw new RequestError(body.error ?? 'Request failed', body.code);
  }

  return res.json() as Promise<{ location: string }>;
}
