import { Router } from 'express';
import {
  callHistoryQuerySchema,
  callIdParamSchema,
  createCallSchema,
  inviteParticipantsSchema,
} from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { callRateLimiter, tokenRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import {
  acceptCallHandler,
  cancelCallHandler,
  createCallHandler,
  declineCallHandler,
  endCallHandler,
  getActiveCallHandler,
  getCallByIdHandler,
  inviteParticipantsHandler,
  issueCallTokenHandler,
  leaveCallHandler,
  listCallsHandler,
} from './callController.js';

export const callsRouter = Router();

callsRouter.use(requireAuth);

callsRouter.post('/', callRateLimiter, validate({ body: createCallSchema }), createCallHandler);
callsRouter.get('/', validate({ query: callHistoryQuerySchema }), listCallsHandler);
callsRouter.get('/active', getActiveCallHandler);

callsRouter.get('/:callId', validate({ params: callIdParamSchema }), getCallByIdHandler);
callsRouter.post(
  '/:callId/invite',
  callRateLimiter,
  validate({ params: callIdParamSchema, body: inviteParticipantsSchema }),
  inviteParticipantsHandler,
);
callsRouter.post(
  '/:callId/accept',
  callRateLimiter,
  validate({ params: callIdParamSchema }),
  acceptCallHandler,
);
callsRouter.post(
  '/:callId/decline',
  callRateLimiter,
  validate({ params: callIdParamSchema }),
  declineCallHandler,
);
callsRouter.post(
  '/:callId/cancel',
  callRateLimiter,
  validate({ params: callIdParamSchema }),
  cancelCallHandler,
);
callsRouter.post(
  '/:callId/leave',
  callRateLimiter,
  validate({ params: callIdParamSchema }),
  leaveCallHandler,
);
callsRouter.post(
  '/:callId/end',
  callRateLimiter,
  validate({ params: callIdParamSchema }),
  endCallHandler,
);
callsRouter.post(
  '/:callId/token',
  tokenRateLimiter,
  validate({ params: callIdParamSchema }),
  issueCallTokenHandler,
);
