import { Router } from 'express';
import { loginSchema, registerSchema } from '@connectly/shared';
import { requireAuth } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import {
  getCsrfHandler,
  getSocketTokenHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
  registerHandler,
} from './authController.js';

export const authRouter = Router();

authRouter.get('/csrf', getCsrfHandler);
authRouter.post('/register', authRateLimiter, validate({ body: registerSchema }), registerHandler);
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), loginHandler);
authRouter.post('/refresh', authRateLimiter, refreshHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.get('/socket-token', requireAuth, getSocketTokenHandler);
