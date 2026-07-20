import { z } from "zod";

const passwordSchema = z.string()
    .min(8, "Password must be at least 8 characters long")
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[a-z]/, "Password must include at least one lowercase letter")
    .regex(/[0-9]/, "Password must include at least one number")
    .regex(/[@$!%*?&]/, "Password must include at least one special character");

const usernameSchema = z.string()
    .min(4, "Username must be at least 4 characters long")
    .max(20, "Username must not exceed 20 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "Username can only contain letters, numbers, hyphens, and underscores")
    .refine((value) => !/^\d+$/.test(value), {
        message: "Username cannot be only numbers",
    })
    .refine((value) => !/[@$!%*?&]/.test(value), {
        message: "Username cannot contain special characters like @$!%*?&",
    });

const login = z.object({
    email: z.string().trim().min(1, "Email is required").email("Invalid email format"),
    password: z.string().min(1, "Password is required")
});

const forgotPassword = z.object({
    email: z.string().trim().min(1, "Email is required").email("Invalid email format"),
});

const activate = z.object({
    token: z.string().min(1, "Token is required"),
});

const register = z.object({
    username: usernameSchema,
    email: z.string().email("Invalid email format"),
    password: passwordSchema,
    password_confirmation: passwordSchema
}).refine((data) => data.password === data.password_confirmation, {
    path: ["password_confirmation"],
    message: "Passwords do not match"
});

const update = z.object({
    username: usernameSchema.optional(),
    email: z.string().email("Invalid email format").optional(),
    password: passwordSchema.optional(),
    password_confirmation: z.string().optional(),
})
.superRefine((data, ctx) => {
    if (data.password && !data.password_confirmation) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["password_confirmation"],
            message: "Password confirmation is required",
        });
    }
    if (data.password && data.password_confirmation && data.password !== data.password_confirmation) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["password_confirmation"],
            message: "Passwords do not match",
        });
    }
})
.transform(({ ...data }) => {
  const clean: { username?: string; email?: string, password?: string, password_confirmation?: string } = {};
  if (data.username !== undefined) clean.username = data.username;
  if (data.email !== undefined) clean.email = data.email;
  if (data.password !== undefined) clean.password = data.password;
  if (data.password_confirmation !== undefined) clean.password_confirmation = data.password_confirmation;
  return clean;
});

const reset = z.object({
    email : z.string().email("Invalid email format").optional(),
    password: passwordSchema.optional(),
    resetToken: z.string().optional()
});

const newPassword = z.object({
    password: passwordSchema,
    password_confirmation: passwordSchema
})
.superRefine((data, ctx) => {
    if (data.password && !data.password_confirmation) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["password_confirmation"],
            message: "Password confirmation is required",
        });
    }
    if (data.password && data.password_confirmation && data.password !== data.password_confirmation) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["password_confirmation"],
            message: "Passwords do not match",
        });
    }
});

const authSchema = {
    login,
    register,
    update,
    reset,
    forgotPassword,
    newPassword,
    activate
}

export type LoginBody    = z.infer<typeof authSchema.login>;
export type RegisterBody = z.infer<typeof authSchema.register>;
export type UpdateBody = z.infer<typeof authSchema.update>;
export type ResetBody = z.infer<typeof authSchema.reset>;
export type ForgotPasswordBody = z.infer<typeof authSchema.forgotPassword>;
export type NewPasswordBody = z.infer<typeof authSchema.newPassword>;
export type ActivateBody = z.infer<typeof authSchema.activate>;

export default authSchema;