import type { IUser } from '../models/User.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: IUser;
      sessionId?: string;
    }
  }
}
