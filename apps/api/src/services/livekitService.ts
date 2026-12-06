import { AccessToken, RoomServiceClient, TrackSource, WebhookReceiver, type WebhookEvent } from 'livekit-server-sdk';
import type { CallType, LiveKitTokenDTO } from '@connectly/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';

const TOKEN_TTL_SECONDS = 10 * 60; // 10 minutes

function getRoomServiceClient(): RoomServiceClient | null {
  if (!env.isLiveKitConfigured) return null;
  const httpUrl = env.LIVEKIT_URL.replace(/^ws:/i, 'http:').replace(/^wss:/i, 'https:');
  return new RoomServiceClient(httpUrl, env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
}

export async function generateParticipantToken(params: {
  roomName: string;
  userId: string;
  userName: string;
  callType: CallType;
}): Promise<LiveKitTokenDTO> {
  if (!env.isLiveKitConfigured) {
    throw new AppError(
      503,
      'MEDIA_NOT_CONFIGURED',
      'LiveKit media credentials are not configured on this server. Add LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET to apps/api/.env to enable real-time audio and video.',
    );
  }

  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: params.userId,
    name: params.userName,
    ttl: TOKEN_TTL_SECONDS,
  });

  const canPublishSources: TrackSource[] =
    params.callType === 'video'
      ? [
          TrackSource.MICROPHONE,
          TrackSource.CAMERA,
          TrackSource.SCREEN_SHARE,
          TrackSource.SCREEN_SHARE_AUDIO,
        ]
      : [TrackSource.MICROPHONE];

  token.addGrant({
    roomJoin: true,
    room: params.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canPublishSources,
  });

  const jwtToken = await token.toJwt();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();

  return {
    token: jwtToken,
    livekitUrl: env.LIVEKIT_URL,
    roomName: params.roomName,
    expiresAt,
  };
}

export async function deleteRoomSafe(roomName: string): Promise<void> {
  const client = getRoomServiceClient();
  if (!client) return;
  try {
    await client.deleteRoom(roomName);
  } catch (err) {
    logger.debug({ err, roomName }, 'LiveKit deleteRoom ignored (room may already be closed)');
  }
}

export async function verifyLiveKitWebhook(
  rawBody: string,
  authHeader: string | undefined,
): Promise<WebhookEvent> {
  if (!env.isLiveKitConfigured) {
    throw new AppError(503, 'MEDIA_NOT_CONFIGURED', 'LiveKit is not configured');
  }
  const receiver = new WebhookReceiver(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return receiver.receive(rawBody, authHeader);
}
