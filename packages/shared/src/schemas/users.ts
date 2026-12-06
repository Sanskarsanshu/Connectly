import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, 'Invalid identifier');

const safeAvatarUrlSchema = z
  .string()
  .trim()
  .max(200_000, 'Avatar data is too large (max 200 KB)')
  .refine(
    (val) => {
      if (val === '') return true;
      if (val.startsWith('https://')) {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'https:';
        } catch {
          return false;
        }
      }
      return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val);
    },
    { message: 'Avatar must be an https:// URL or a small PNG/JPEG/WEBP/GIF data URL' },
  );

export const privacySettingsSchema = z.object({
  showOnlineStatus: z.boolean(),
  searchableByName: z.boolean(),
});

export const notificationSettingsSchema = z.object({
  inAppEnabled: z.boolean(),
  browserEnabled: z.boolean(),
  soundEnabled: z.boolean(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    avatarUrl: safeAvatarUrlSchema.nullable().optional(),
    privacySettings: privacySettingsSchema.partial().optional(),
    notificationSettings: notificationSettingsSchema.partial().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field must be provided',
  });

export const userSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Enter at least 2 characters to search').max(100),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UserSearchQuery = z.infer<typeof userSearchQuerySchema>;
