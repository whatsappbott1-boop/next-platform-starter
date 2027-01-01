import { z } from 'zod';
import { displayNameSchema } from '../profile/profile.schemas.js';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Enter a valid email address.' }));

export const registerSchema = z.strictObject({
  email: emailSchema,
  // The upper bound keeps hashing cost predictable.
  password: z.string().min(10).max(128),
  displayName: displayNameSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.strictObject({ refreshToken: z.string().max(200) });
export type RefreshInput = z.infer<typeof refreshSchema>;
