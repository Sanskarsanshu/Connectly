import { Router } from 'express';
import {
  contactUserParamSchema,
  createContactRequestSchema,
  requestIdParamSchema,
  respondContactRequestSchema,
} from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { contactRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import {
  listBlockedUsersHandler,
  listContactRequestsHandler,
  listContactsHandler,
  removeContactHandler,
  respondContactRequestHandler,
  sendContactRequestHandler,
} from './contactsController.js';

export const contactsRouter = Router();

contactsRouter.use(requireAuth);

contactsRouter.get('/', listContactsHandler);
contactsRouter.get('/requests', listContactRequestsHandler);
contactsRouter.get('/blocked', listBlockedUsersHandler);

contactsRouter.post(
  '/requests',
  contactRateLimiter,
  validate({ body: createContactRequestSchema }),
  sendContactRequestHandler,
);

contactsRouter.patch(
  '/requests/:id',
  contactRateLimiter,
  validate({ params: requestIdParamSchema, body: respondContactRequestSchema }),
  respondContactRequestHandler,
);

contactsRouter.delete(
  '/:userId',
  contactRateLimiter,
  validate({ params: contactUserParamSchema }),
  removeContactHandler,
);
