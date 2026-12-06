import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import {
  createCallSchema,
  socketCallActionSchema,
  socketCallRespondSchema,
  socketPresenceVisibilitySchema,
  socketTypingSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@connectly/shared';
import { allowedOrigins } from '../config/env.js';
import { logger } from '../config/logger.js';
import { UserModel } from '../models/User.js';
import {
  acceptCall,
  cancelCall,
  cancelDisconnectGraceCheck,
  createCall,
  declineCall,
  leaveCall,
  scheduleCallerDisconnectCheck,
} from '../modules/calls/callService.js';
import {
  getAcceptedContactIds,
  getRelationshipBetween,
  updateMyProfile,
} from '../modules/users/usersService.js';
import { ACCESS_COOKIE_NAME, parseCookieHeader } from '../utils/cookies.js';
import { verifySocketOrAccessToken } from '../utils/tokens.js';
import { presenceManager } from './presenceManager.js';
import { setSocketServer } from './socketEmitter.js';

export function attachSocketServer(httpServer: HttpServer) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (origin && !allowedOrigins.includes(origin)) {
        next(new Error('Forbidden origin'));
        return;
      }

      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      const token = cookies[ACCESS_COOKIE_NAME] || authToken;
      if (!token) {
        next(new Error('Authentication required'));
        return;
      }

      const payload = verifySocketOrAccessToken(token);
      const user = await UserModel.findById(payload.sub);
      if (!user || user.status !== 'active') {
        next(new Error('User is not active'));
        return;
      }

      socket.data.userId = user._id.toString();
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId: string = socket.data.userId;
    await socket.join(`user:${userId}`);
    cancelDisconnectGraceCheck(userId);

    const { becameOnline } = presenceManager.addSocket(userId, socket.id);

    if (becameOnline) {
      try {
        const user = await UserModel.findById(userId);
        if (user && user.status === 'active') {
          user.lastSeenAt = new Date();
          await user.save();

          if (user.privacySettings.showOnlineStatus) {
            const contactIds = await getAcceptedContactIds(userId);
            for (const cid of contactIds) {
              io.to(`user:${cid}`).emit('presence:update', {
                userId,
                isOnline: true,
                lastSeenAt: user.lastSeenAt.toISOString(),
              });
            }
          }
        }
      } catch (err) {
        logger.error({ err, userId }, 'Error broadcasting online presence');
      }
    }

    socket.on('presence:heartbeat', () => {
      presenceManager.recordHeartbeat(userId, socket.id);
    });

    socket.on('presence:set-visibility', async (payload) => {
      try {
        const parsed = socketPresenceVisibilitySchema.safeParse(payload);
        if (!parsed.success) return;
        const user = await UserModel.findById(userId);
        if (!user || user.status !== 'active') return;
        await updateMyProfile(user, {
          privacySettings: { showOnlineStatus: parsed.data.showOnlineStatus },
        });
      } catch (err) {
        logger.debug({ err, userId }, 'presence:set-visibility failed');
      }
    });

    socket.on('call:invite', async (payload, ack) => {
      try {
        const parsed = createCallSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid invite' });
          return;
        }
        const user = await UserModel.findById(userId);
        if (!user || user.status !== 'active') {
          ack?.({ ok: false, error: 'Unauthorized' });
          return;
        }
        const { call, recipientOffline } = await createCall(user, parsed.data);
        if (recipientOffline) {
          ack?.({ ok: false, call, error: 'Recipient is currently offline' });
          return;
        }
        ack?.({ ok: true, call });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to create call' });
      }
    });

    socket.on('call:respond', async (payload, ack) => {
      try {
        const parsed = socketCallRespondSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: 'Invalid response payload' });
          return;
        }
        const user = await UserModel.findById(userId);
        if (!user || user.status !== 'active') {
          ack?.({ ok: false, error: 'Unauthorized' });
          return;
        }
        const call =
          parsed.data.action === 'accept'
            ? await acceptCall(user, parsed.data.callId)
            : await declineCall(user, parsed.data.callId);
        ack?.({ ok: true, call });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to respond' });
      }
    });

    socket.on('call:cancel', async (payload, ack) => {
      try {
        const parsed = socketCallActionSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: 'Invalid payload' });
          return;
        }
        const user = await UserModel.findById(userId);
        if (!user || user.status !== 'active') {
          ack?.({ ok: false, error: 'Unauthorized' });
          return;
        }
        const call = await cancelCall(user, parsed.data.callId);
        ack?.({ ok: true, call });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to cancel call' });
      }
    });

    socket.on('call:leave', async (payload, ack) => {
      try {
        const parsed = socketCallActionSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: 'Invalid payload' });
          return;
        }
        const user = await UserModel.findById(userId);
        if (!user || user.status !== 'active') {
          ack?.({ ok: false, error: 'Unauthorized' });
          return;
        }
        const call = await leaveCall(user, parsed.data.callId);
        ack?.({ ok: true, call });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to leave call' });
      }
    });

    socket.on('chat:typing', async (payload) => {
      try {
        const parsed = socketTypingSchema.safeParse(payload);
        if (!parsed.success) return;
        const { recipientId, isTyping } = parsed.data;
        if (recipientId === userId) return;
        const rel = await getRelationshipBetween(userId, recipientId);
        if (!rel || rel.status !== 'accepted') return;
        io.to(`user:${recipientId}`).emit('chat:typing', { userId, isTyping });
      } catch (err) {
        logger.debug({ err, userId }, 'chat:typing failed');
      }
    });

    socket.on('disconnect', async () => {
      const { becameOffline } = presenceManager.removeSocket(userId, socket.id);
      if (becameOffline) {
        try {
          const now = new Date();
          const user = await UserModel.findByIdAndUpdate(
            userId,
            { $set: { lastSeenAt: now } },
            { new: true },
          );
          if (user && user.status === 'active' && user.privacySettings.showOnlineStatus) {
            const contactIds = await getAcceptedContactIds(userId);
            for (const cid of contactIds) {
              io.to(`user:${cid}`).emit('presence:update', {
                userId,
                isOnline: false,
                lastSeenAt: now.toISOString(),
              });
            }
          }
          scheduleCallerDisconnectCheck(userId);
        } catch (err) {
          logger.error({ err, userId }, 'Error during socket disconnect cleanup');
        }
      }
    });
  });

  setSocketServer(io);
  return io;
}
