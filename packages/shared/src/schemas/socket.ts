import { z } from 'zod';
import { callTypeSchema } from './calls.js';
import { objectIdSchema } from './users.js';

export const socketPresenceVisibilitySchema = z.object({
  showOnlineStatus: z.boolean(),
});

export const socketCallInviteSchema = z.object({
  scope: z.enum(['direct', 'group']),
  callType: callTypeSchema,
  recipientId: objectIdSchema.optional(),
  participantIds: z.array(objectIdSchema).optional(),
  title: z.string().trim().min(1).max(80).optional(),
});

export const socketCallRespondSchema = z.object({
  callId: objectIdSchema,
  action: z.enum(['accept', 'decline']),
});

export const socketCallActionSchema = z.object({
  callId: objectIdSchema,
});
