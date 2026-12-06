import { z } from 'zod';
import { objectIdSchema } from './users.js';

export const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(2000, 'Message must be 2,000 characters or fewer'),
});

export const chatMessagesQuerySchema = z.object({
  before: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const chatPeerParamSchema = z.object({
  userId: objectIdSchema,
});

export const socketTypingSchema = z.object({
  recipientId: objectIdSchema,
  isTyping: z.boolean(),
});

export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ChatMessagesQuery = z.infer<typeof chatMessagesQuerySchema>;
export type SocketTypingInput = z.infer<typeof socketTypingSchema>;
