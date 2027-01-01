import { z } from 'zod';

export const displayNameSchema = z
  .string()
  .trim()
  .normalize('NFKC')
  .regex(/^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}]|[ _-](?=[\p{L}\p{N}]))*$/u, {
    error: 'Use letters and numbers, with single spaces, hyphens or underscores between them.',
  })
  // The u flag makes this count code points, as char_length() does in the database.
  .regex(/^.{3,20}$/u, { error: 'Use between 3 and 20 characters.' });

const optionId = z.string().max(64);

export const updateProfileSchema = z.strictObject({
  /** The version the change is based on. */
  version: z.number().int().positive(),
  displayName: displayNameSchema.optional(),
  settings: z
    .strictObject({
      cameraSensitivity: z.number().int().min(10).max(300),
      cameraInvertY: z.boolean(),
    })
    .partial()
    .optional(),
  character: z
    .strictObject({ bodyType: optionId, skinTone: optionId, hairStyle: optionId, outfit: optionId })
    .partial()
    .optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
