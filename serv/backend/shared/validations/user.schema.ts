import { z } from "zod";

const createUser = z.object({
  name: z.string().min(4).max(20),
  email: z.string().email('Invalid email'),
  password: z.string().min(8),
});

const updateUser = z.object({
  name: z.string().min(4).max(20).optional(),
  email: z.string().email().optional(),
}).refine(data => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
}).transform((data) => {
  const clean: { name?: string; email?: string } = {};
  if (data.name !== undefined) clean.name = data.name;
  if (data.email !== undefined) clean.email = data.email;
  return clean;
});

export const userSchemas = { createUser, updateUser };

// Typage inféré automatiquement depuis le schema — pas besoin de DTO séparé
export type CreateUserInput = z.infer<typeof createUser>;
export type UpdateUserInput = z.infer<typeof updateUser>;
