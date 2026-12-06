import { Router } from 'express';
import {
  deleteAccountSchema,
  updateProfileSchema,
  userSearchQuerySchema,
} from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { searchRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { deleteMeHandler, searchUsersHandler, updateMeHandler } from './usersController.js';

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get(
  '/search',
  searchRateLimiter,
  validate({ query: userSearchQuerySchema }),
  searchUsersHandler,
);

usersRouter.patch('/me', validate({ body: updateProfileSchema }), updateMeHandler);
usersRouter.delete('/me', validate({ body: deleteAccountSchema }), deleteMeHandler);
