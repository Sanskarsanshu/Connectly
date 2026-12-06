import { z } from 'zod';
import { objectIdSchema } from './users.js';

export const createContactRequestSchema = z.object({
  recipientId: objectIdSchema,
});

export const respondContactRequestSchema = z.object({
  action: z.enum(['accept', 'reject', 'cancel']),
});

export const contactUserParamSchema = z.object({
  userId: objectIdSchema,
});

export const requestIdParamSchema = z.object({
  id: objectIdSchema,
});

export type CreateContactRequestInput = z.infer<typeof createContactRequestSchema>;
export type RespondContactRequestInput = z.infer<typeof respondContactRequestSchema>;
