export type LoginPayload = { email: string; password: string };
export type SignupPayload = { username: string; email: string; password: string; password_confirmation: string };
export type UpdatePayload = { username?: string; email?: string; password?: string; password_confirmation?: string };
export const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';