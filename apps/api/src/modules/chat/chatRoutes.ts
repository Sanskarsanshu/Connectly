import { Router } from 'express';
import {
  chatMessagesQuerySchema,
  chatPeerParamSchema,
  sendMessageSchema,
} from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { chatRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import {
  listConversationsHandler,
  listMessagesHandler,
  markReadHandler,
  sendMessageHandler,
} from './chatController.js';

export const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.get('/conversations', listConversationsHandler);

chatRouter.get(
  '/:userId/messages',
  validate({ params: chatPeerParamSchema, query: chatMessagesQuerySchema }),
  listMessagesHandler,
);

chatRouter.post(
  '/:userId/messages',
  chatRateLimiter,
  validate({ params: chatPeerParamSchema, body: sendMessageSchema }),
  sendMessageHandler,
);

chatRouter.post(
  '/:userId/read',
  validate({ params: chatPeerParamSchema }),
  markReadHandler,
);
