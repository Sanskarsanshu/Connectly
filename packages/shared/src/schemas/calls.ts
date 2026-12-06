import { z } from 'zod';
import { objectIdSchema } from './users.js';

export const callTypeSchema = z.enum(['audio', 'video']);
export const callScopeSchema = z.enum(['direct', 'group']);
export const callStatusSchema = z.enum([
  'ringing',
  'active',
  'completed',
  'missed',
  'declined',
  'cancelled',
  'failed',
]);

export const createCallSchema = z
  .object({
    scope: callScopeSchema,
    callType: callTypeSchema,
    recipientId: objectIdSchema.optional(),
    participantIds: z.array(objectIdSchema).max(20).optional(),
    title: z.string().trim().min(1).max(80).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scope === 'direct') {
      if (!data.recipientId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recipientId'],
          message: 'Direct calls require a recipientId',
        });
      }
    } else if (data.scope === 'group') {
      if (!data.participantIds || data.participantIds.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['participantIds'],
          message: 'Group calls require at least one invited contact',
        });
      }
    }
  });

export const inviteParticipantsSchema = z.object({
  participantIds: z.array(objectIdSchema).min(1).max(20),
});

export const callIdParamSchema = z.object({
  callId: objectIdSchema,
});

export const callHistoryQuerySchema = z.object({
  scope: callScopeSchema.optional(),
  callType: callTypeSchema.optional(),
  status: callStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export type CreateCallInput = z.infer<typeof createCallSchema>;
export type InviteParticipantsInput = z.infer<typeof inviteParticipantsSchema>;
export type CallHistoryQuery = z.infer<typeof callHistoryQuerySchema>;
