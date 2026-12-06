import { Router } from 'express';
import { contactUserParamSchema } from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { contactRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { blockUserHandler, unblockUserHandler } from './contactsController.js';

export const blocksRouter = Router();

blocksRouter.use(requireAuth);

blocksRouter.post(
  '/:userId',
  contactRateLimiter,
  validate({ params: contactUserParamSchema }),
  blockUserHandler,
);

blocksRouter.delete(
  '/:userId',
  contactRateLimiter,
  validate({ params: contactUserParamSchema }),
  unblockUserHandler,
);
