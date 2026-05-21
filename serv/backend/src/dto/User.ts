export interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  // role: "admin" | "user";
  emailVerified: boolean;
  createdAt: Date;
}

export interface CreateUserDto {
  email: string;
  name?: string;
  // role?: "admin" | "user";
  password: string;
}

export interface UpdateUserDto {
  email?: string;
  name?: string;
  passwordHash?: string;
  // role?: "admin" | "user";
}
