import crypto from 'node:crypto';
import mongoose from 'mongoose';
import type {
  CallDTO,
  CallHistoryQuery,
  CallParticipantDTO,
  CreateCallInput,
  LiveKitTokenDTO,
} from '@connectly/shared';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../middleware/errorHandler.js';
import { CallModel, type ICall } from '../../models/Call.js';
import { CallParticipantModel, type ICallParticipant } from '../../models/CallParticipant.js';
import { getCanonicalPair, RelationshipModel } from '../../models/Relationship.js';
import { toPublicUser, UserModel, type IUser } from '../../models/User.js';
import { presenceManager } from '../../realtime/presenceManager.js';
import { emitToUser, emitToUsers } from '../../realtime/socketEmitter.js';
import {
  deleteRoomSafe,
  generateParticipantToken,
  verifyLiveKitWebhook,
} from '../../services/livekitService.js';
import { registerOnUsersBlockedHook } from '../contacts/contactsService.js';

const ringTimers = new Map<string, NodeJS.Timeout>();
const disconnectGraceTimers = new Map<string, NodeJS.Timeout>();
let sweeperInterval: NodeJS.Timeout | null = null;

function clearRingTimer(callId: string): void {
  const t = ringTimers.get(callId);
  if (t) {
    clearTimeout(t);
    ringTimers.delete(callId);
  }
}

function scheduleRingTimeout(callId: string): void {
  clearRingTimer(callId);
  const timer = setTimeout(() => {
    ringTimers.delete(callId);
    void expireRingingCall(callId).catch((err) => {
      logger.error({ err, callId }, 'Failed to expire ringing call');
    });
  }, env.CALL_RING_TIMEOUT_MS);
  timer.unref();
  ringTimers.set(callId, timer);
}

export function stopAllCallTimers(): void {
  for (const t of ringTimers.values()) clearTimeout(t);
  ringTimers.clear();
  for (const t of disconnectGraceTimers.values()) clearTimeout(t);
  disconnectGraceTimers.clear();
  if (sweeperInterval) {
    clearInterval(sweeperInterval);
    sweeperInterval = null;
  }
}

export function startStaleCallSweeper(): void {
  if (sweeperInterval) return;
  sweeperInterval = setInterval(() => {
    void sweepStaleCalls().catch((err) => {
      logger.error({ err }, 'Stale call sweeper error');
    });
  }, 30_000);
  sweeperInterval.unref();
}

async function sweepStaleCalls(): Promise<void> {
  const ringCutoff = new Date(Date.now() - env.CALL_RING_TIMEOUT_MS - 5_000);
  const staleRinging = await CallModel.find({
    status: 'ringing',
    createdAt: { $lt: ringCutoff },
  })
    .select('_id')
    .lean();

  for (const c of staleRinging) {
    await expireRingingCall(c._id.toString());
  }

  // Also close active calls whose participants all went offline > 2 minutes ago
  const activeCalls = await CallModel.find({
    status: 'active',
    updatedAt: { $lt: new Date(Date.now() - 2 * 60_000) },
  }).exec();

  for (const call of activeCalls) {
    const anyOnline = call.activeParticipantIds.some((pid) =>
      presenceManager.isOnline(pid.toString()),
    );
    if (!anyOnline) {
      await finalizeCall(call, 'completed', 'all_participants_disconnected');
    }
  }
}

async function expireRingingCall(callId: string): Promise<void> {
  const call = await CallModel.findById(callId);
  if (!call || call.status !== 'ringing') return;

  await CallParticipantModel.updateMany(
    { callId: call._id, inviteStatus: 'invited' },
    { $set: { inviteStatus: 'missed', finalStatus: 'missed' } },
  );

  await finalizeCall(call, 'missed', 'ring_timeout');
}

async function buildCallDTO(call: ICall): Promise<CallDTO> {
  const participantDocs = await CallParticipantModel.find({ callId: call._id }).exec();
  const userIds = Array.from(
    new Set([
      ...call.participantIds.map((id) => id.toString()),
      ...participantDocs.map((p) => p.userId.toString()),
    ]),
  );

  const users = await UserModel.find({
    _id: { $in: userIds.map((id) => new mongoose.Types.ObjectId(id)) },
  }).exec();

  const userMap = new Map<string, IUser>(users.map((u) => [u._id.toString(), u]));
  const partMap = new Map<string, ICallParticipant>(
    participantDocs.map((p) => [p.userId.toString(), p]),
  );

  const participants: CallParticipantDTO[] = userIds.map((uid) => {
    const u = userMap.get(uid);
    const p = partMap.get(uid);
    const pub = u
      ? toPublicUser(u, {
          isOnline: presenceManager.isOnline(uid),
          respectVisibility: true,
        })
      : {
          id: uid,
          name: 'Former User',
          avatarUrl: null,
          status: 'deleted' as const,
          isOnline: false,
          lastSeenAt: null,
        };

    return {
      userId: uid,
      user: pub,
      role: p?.role ?? (call.createdBy.toString() === uid ? 'host' : 'participant'),
      inviteStatus: p?.inviteStatus ?? 'invited',
      joinedAt: p?.joinedAt ? p.joinedAt.toISOString() : null,
      leftAt: p?.leftAt ? p.leftAt.toISOString() : null,
    };
  });

  return {
    id: call._id.toString(),
    roomName: call.roomName,
    title: call.title ?? null,
    createdBy: call.createdBy.toString(),
    callType: call.callType,
    scope: call.scope,
    status: call.status,
    maxParticipants: call.maxParticipants,
    participants,
    startedAt: call.startedAt ? call.startedAt.toISOString() : null,
    endedAt: call.endedAt ? call.endedAt.toISOString() : null,
    durationSeconds: call.durationSeconds ?? null,
    createdAt: call.createdAt.toISOString(),
  };
}

async function finalizeCall(
  call: ICall,
  status: 'completed' | 'missed' | 'declined' | 'cancelled' | 'failed',
  reason: string,
): Promise<CallDTO> {
  clearRingTimer(call._id.toString());
  const now = new Date();
  call.status = status;
  call.endedAt = call.endedAt ?? now;
  call.activeParticipantIds = [];
  if (call.startedAt) {
    call.durationSeconds = Math.max(
      0,
      Math.round((call.endedAt.getTime() - call.startedAt.getTime()) / 1000),
    );
  } else {
    call.durationSeconds = 0;
  }
  await call.save();

  await CallParticipantModel.updateMany(
    { callId: call._id, inviteStatus: 'joined', leftAt: null },
    { $set: { leftAt: now, inviteStatus: 'left', finalStatus: status } },
  );

  const dto = await buildCallDTO(call);
  const allIds = call.participantIds.map((id) => id.toString());
  emitToUsers(allIds, 'call:ended', { callId: dto.id, reason, call: dto });

  void deleteRoomSafe(call.roomName);
  return dto;
}

async function assertAcceptedAndNotBlocked(user1Id: string, user2Id: string): Promise<IUser> {
  const target = await UserModel.findById(user2Id);
  if (!target || target.status !== 'active') {
    throw new AppError(404, 'USER_NOT_FOUND', 'Recipient user is not available');
  }

  const { userA, userB } = getCanonicalPair(user1Id, user2Id);
  const rel = await RelationshipModel.findOne({ userA, userB });

  if (!rel) {
    throw new AppError(
      403,
      'NOT_A_CONTACT',
      'You can only call users who have accepted your contact request',
    );
  }
  if (rel.status === 'blocked') {
    throw new AppError(403, 'BLOCKED', 'Calling is not permitted between blocked users');
  }
  if (rel.status !== 'accepted') {
    throw new AppError(
      403,
      'NOT_A_CONTACT',
      'Contact request must be accepted before calling',
    );
  }

  return target;
}

async function assertNoBlockBetweenUsers(user1Id: string, user2Id: string): Promise<void> {
  const { userA, userB } = getCanonicalPair(user1Id, user2Id);
  const rel = await RelationshipModel.findOne({ userA, userB, status: 'blocked' }).lean();
  if (rel) {
    throw new AppError(403, 'BLOCKED', 'Calling is not permitted because a block is active');
  }
}

async function hasBusyCall(userId: string): Promise<boolean> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const existing = await CallModel.findOne({
    status: { $in: ['ringing', 'active'] },
    $or: [{ activeParticipantIds: userObjId }, { createdBy: userObjId, status: 'ringing' }],
  })
    .select('_id')
    .lean();
  return Boolean(existing);
}

export async function createCall(
  caller: IUser,
  input: CreateCallInput,
): Promise<{ call: CallDTO; recipientOffline: boolean }> {
  const callerId = caller._id.toString();

  if (await hasBusyCall(callerId)) {
    throw new AppError(409, 'CALLER_BUSY', 'You already have an active or ringing call');
  }

  const retentionMs = env.CALL_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + retentionMs);
  const roomName = `call_${crypto.randomBytes(16).toString('hex')}`;

  if (input.scope === 'direct') {
    const recipientId = input.recipientId!;
    if (recipientId === callerId) {
      throw new AppError(400, 'SELF_CALL', 'You cannot call yourself');
    }

    const recipient = await assertAcceptedAndNotBlocked(callerId, recipientId);

    if (await hasBusyCall(recipientId)) {
      throw new AppError(409, 'RECIPIENT_BUSY', `${recipient.name} is currently on another call`);
    }

    const recipientOnline = presenceManager.isOnline(recipientId);
    if (!recipientOnline) {
      // Honest offline handling: log missed attempt immediately, never fake ringing
      const missedCall = await CallModel.create({
        roomName,
        title: null,
        createdBy: caller._id,
        callType: input.callType,
        scope: 'direct',
        participantIds: [caller._id, recipient._id],
        activeParticipantIds: [],
        maxParticipants: 2,
        status: 'missed',
        startedAt: null,
        endedAt: new Date(),
        durationSeconds: 0,
        expiresAt,
      });

      await CallParticipantModel.insertMany([
        {
          callId: missedCall._id,
          userId: caller._id,
          role: 'host',
          inviteStatus: 'joined',
          joinedAt: missedCall.createdAt,
          leftAt: missedCall.endedAt,
          finalStatus: 'missed',
        },
        {
          callId: missedCall._id,
          userId: recipient._id,
          role: 'participant',
          inviteStatus: 'missed',
          finalStatus: 'missed',
        },
      ]);

      const dto = await buildCallDTO(missedCall);
      return { call: dto, recipientOffline: true };
    }

    const call = await CallModel.create({
      roomName,
      title: null,
      createdBy: caller._id,
      callType: input.callType,
      scope: 'direct',
      participantIds: [caller._id, recipient._id],
      activeParticipantIds: [caller._id],
      maxParticipants: 2,
      status: 'ringing',
      expiresAt,
    });

    await CallParticipantModel.insertMany([
      {
        callId: call._id,
        userId: caller._id,
        role: 'host',
        inviteStatus: 'joined',
        joinedAt: new Date(),
      },
      {
        callId: call._id,
        userId: recipient._id,
        role: 'participant',
        inviteStatus: 'invited',
      },
    ]);

    scheduleRingTimeout(call._id.toString());

    const dto = await buildCallDTO(call);
    const callerPub = toPublicUser(caller, { isOnline: true, respectVisibility: true });

    emitToUser(callerId, 'call:ringing', { call: dto });
    emitToUser(recipientId, 'call:incoming', { call: dto, caller: callerPub });

    return { call: dto, recipientOffline: false };
  }

  // Group call
  const uniqueInviteeIds = Array.from(
    new Set((input.participantIds ?? []).filter((id) => id !== callerId)),
  );
  if (uniqueInviteeIds.length === 0) {
    throw new AppError(400, 'NO_PARTICIPANTS', 'Select at least one accepted contact to invite');
  }

  const totalCount = 1 + uniqueInviteeIds.length;
  if (totalCount > env.MAX_GROUP_PARTICIPANTS) {
    throw new AppError(
      400,
      'PARTICIPANT_LIMIT_EXCEEDED',
      `Group calls are limited to ${env.MAX_GROUP_PARTICIPANTS} participants`,
    );
  }

  const invitees: IUser[] = [];
  for (const inviteeId of uniqueInviteeIds) {
    const invitee = await assertAcceptedAndNotBlocked(callerId, inviteeId);
    invitees.push(invitee);
  }

  const call = await CallModel.create({
    roomName,
    title: input.title ?? null,
    createdBy: caller._id,
    callType: input.callType,
    scope: 'group',
    participantIds: [caller._id, ...invitees.map((u) => u._id)],
    activeParticipantIds: [caller._id],
    maxParticipants: env.MAX_GROUP_PARTICIPANTS,
    status: 'ringing',
    expiresAt,
  });

  await CallParticipantModel.insertMany([
    {
      callId: call._id,
      userId: caller._id,
      role: 'host',
      inviteStatus: 'joined',
      joinedAt: new Date(),
    },
    ...invitees.map((u) => ({
      callId: call._id,
      userId: u._id,
      role: 'participant' as const,
      inviteStatus: 'invited' as const,
    })),
  ]);

  scheduleRingTimeout(call._id.toString());

  const dto = await buildCallDTO(call);
  const callerPub = toPublicUser(caller, { isOnline: true, respectVisibility: true });

  emitToUser(callerId, 'call:ringing', { call: dto });
  for (const inviteeId of uniqueInviteeIds) {
    emitToUser(inviteeId, 'call:incoming', { call: dto, caller: callerPub });
  }

  return { call: dto, recipientOffline: false };
}

export async function inviteToGroupCall(
  actor: IUser,
  callId: string,
  participantIds: string[],
): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  if (call.scope !== 'group') {
    throw new AppError(400, 'NOT_A_GROUP_CALL', 'Cannot invite additional users to a direct call');
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    throw new AppError(409, 'CALL_ENDED', 'This call has already ended');
  }

  const isHost = call.createdBy.toString() === actorId;
  const isActiveMember = call.activeParticipantIds.some((id) => id.toString() === actorId);
  if (!isHost && !isActiveMember) {
    throw new AppError(403, 'FORBIDDEN', 'Only active participants or the host can invite others');
  }

  const existingSet = new Set(call.participantIds.map((id) => id.toString()));
  const newIds = Array.from(new Set(participantIds)).filter((id) => !existingSet.has(id));

  if (newIds.length === 0) {
    return buildCallDTO(call);
  }

  if (call.participantIds.length + newIds.length > call.maxParticipants) {
    throw new AppError(
      400,
      'PARTICIPANT_LIMIT_EXCEEDED',
      `Group calls are limited to ${call.maxParticipants} participants`,
    );
  }

  const newUsers: IUser[] = [];
  for (const id of newIds) {
    const u = await assertAcceptedAndNotBlocked(actorId, id);
    newUsers.push(u);
  }

  call.participantIds.push(...newUsers.map((u) => u._id));
  await call.save();

  await CallParticipantModel.insertMany(
    newUsers.map((u) => ({
      callId: call._id,
      userId: u._id,
      role: 'participant' as const,
      inviteStatus: 'invited' as const,
    })),
  );

  const dto = await buildCallDTO(call);
  const actorPub = toPublicUser(actor, { isOnline: true, respectVisibility: true });

  for (const id of newIds) {
    emitToUser(id, 'call:incoming', { call: dto, caller: actorPub });
  }
  emitToUsers(
    call.participantIds.map((id) => id.toString()),
    'call:ringing',
    { call: dto },
  );

  return dto;
}

export async function acceptCall(actor: IUser, callId: string): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isInvited = call.participantIds.some((id) => id.toString() === actorId);
  if (!isInvited) {
    throw new AppError(403, 'FORBIDDEN', 'You are not invited to this call');
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    throw new AppError(409, 'CALL_NOT_JOINABLE', 'This call is no longer active');
  }

  if (call.scope === 'direct') {
    const otherId = call.participantIds.find((id) => id.toString() !== actorId)?.toString();
    if (otherId) {
      await assertNoBlockBetweenUsers(actorId, otherId);
    }
  } else {
    await assertNoBlockBetweenUsers(actorId, call.createdBy.toString());
  }

  const now = new Date();
  await CallParticipantModel.findOneAndUpdate(
    { callId: call._id, userId: actor._id },
    {
      $set: {
        inviteStatus: 'joined',
        joinedAt: now,
        leftAt: null,
      },
    },
    { upsert: true },
  );

  const alreadyActive = call.activeParticipantIds.some((id) => id.toString() === actorId);
  if (!alreadyActive) {
    if (call.activeParticipantIds.length >= call.maxParticipants) {
      throw new AppError(
        400,
        'PARTICIPANT_LIMIT_EXCEEDED',
        `Call has reached the maximum of ${call.maxParticipants} participants`,
      );
    }
    call.activeParticipantIds.push(actor._id);
  }

  if (call.status === 'ringing') {
    call.status = 'active';
    call.startedAt = now;
    clearRingTimer(callId);
  }

  await call.save();

  const dto = await buildCallDTO(call);
  const allIds = call.participantIds.map((id) => id.toString());
  const actorPub = toPublicUser(actor, { isOnline: true, respectVisibility: true });

  emitToUsers(allIds, 'call:accepted', { callId: dto.id, userId: actorId, call: dto });
  emitToUsers(allIds, 'call:participant-joined', {
    callId: dto.id,
    user: actorPub,
    call: dto,
  });

  return dto;
}

export async function declineCall(actor: IUser, callId: string): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isInvited = call.participantIds.some((id) => id.toString() === actorId);
  if (!isInvited) {
    throw new AppError(403, 'FORBIDDEN', 'You are not part of this call');
  }

  if (call.createdBy.toString() === actorId) {
    throw new AppError(400, 'CANNOT_DECLINE_OWN_CALL', 'Use cancel or end for a call you started');
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    throw new AppError(409, 'INVALID_STATE', 'Call has already ended');
  }

  await CallParticipantModel.updateOne(
    { callId: call._id, userId: actor._id },
    { $set: { inviteStatus: 'declined', finalStatus: 'declined' } },
  );

  if (call.scope === 'direct') {
    const dto = await finalizeCall(call, 'declined', 'declined_by_recipient');
    emitToUsers(
      call.participantIds.map((id) => id.toString()),
      'call:declined',
      { callId: dto.id, userId: actorId, call: dto },
    );
    return dto;
  }

  // Group call: notify participants, end only if still ringing and all invitees declined
  const parts = await CallParticipantModel.find({ callId: call._id }).lean();
  const nonHostParts = parts.filter((p) => p.userId.toString() !== call.createdBy.toString());
  const allDeclined = nonHostParts.every((p) => p.inviteStatus === 'declined');

  if (call.status === 'ringing' && allDeclined) {
    const dto = await finalizeCall(call, 'declined', 'all_invitees_declined');
    emitToUsers(
      call.participantIds.map((id) => id.toString()),
      'call:declined',
      { callId: dto.id, userId: actorId, call: dto },
    );
    return dto;
  }

  const dto = await buildCallDTO(call);
  emitToUsers(
    call.participantIds.map((id) => id.toString()),
    'call:declined',
    { callId: dto.id, userId: actorId, call: dto },
  );
  return dto;
}

export async function cancelCall(actor: IUser, callId: string): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  if (call.createdBy.toString() !== actorId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the caller can cancel a ringing call');
  }

  if (call.status !== 'ringing') {
    throw new AppError(409, 'INVALID_STATE', 'Only a ringing call can be cancelled');
  }

  await CallParticipantModel.updateMany(
    { callId: call._id, inviteStatus: 'invited' },
    { $set: { inviteStatus: 'missed', finalStatus: 'cancelled' } },
  );

  const dto = await finalizeCall(call, 'cancelled', 'cancelled_by_caller');
  emitToUsers(
    call.participantIds.map((id) => id.toString()),
    'call:cancelled',
    { callId: dto.id, cancelledBy: actorId, call: dto },
  );
  return dto;
}

export async function leaveCall(actor: IUser, callId: string): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isParticipant = call.participantIds.some((id) => id.toString() === actorId);
  if (!isParticipant) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant of this call');
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    return buildCallDTO(call);
  }

  const now = new Date();
  call.activeParticipantIds = call.activeParticipantIds.filter(
    (id) => id.toString() !== actorId,
  );
  await call.save();

  await CallParticipantModel.updateOne(
    { callId: call._id, userId: actor._id },
    { $set: { inviteStatus: 'left', leftAt: now } },
  );

  const allIds = call.participantIds.map((id) => id.toString());

  if (call.scope === 'direct' || call.activeParticipantIds.length === 0) {
    const finalStatus =
      call.status === 'ringing'
        ? call.createdBy.toString() === actorId
          ? 'cancelled'
          : 'missed'
        : 'completed';
    const dto = await finalizeCall(call, finalStatus, 'participant_left');
    emitToUsers(allIds, 'call:participant-left', {
      callId: dto.id,
      userId: actorId,
      call: dto,
    });
    return dto;
  }

  const dto = await buildCallDTO(call);
  emitToUsers(allIds, 'call:participant-left', {
    callId: dto.id,
    userId: actorId,
    call: dto,
  });
  return dto;
}

export async function endCallForEveryone(actor: IUser, callId: string): Promise<CallDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isParticipant = call.participantIds.some((id) => id.toString() === actorId);
  if (!isParticipant) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant of this call');
  }

  if (call.scope === 'group' && call.createdBy.toString() !== actorId) {
    throw new AppError(
      403,
      'HOST_ONLY',
      'Only the room host can end a group call for everyone',
    );
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    return buildCallDTO(call);
  }

  const finalStatus = call.status === 'ringing' ? 'cancelled' : 'completed';
  return finalizeCall(call, finalStatus, 'ended_by_host');
}

export async function getCallById(actorId: string, callId: string): Promise<CallDTO> {
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isParticipant = call.participantIds.some((id) => id.toString() === actorId);
  if (!isParticipant) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this call');
  }

  return buildCallDTO(call);
}

export async function getActiveCallForUser(userId: string): Promise<CallDTO | null> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const call = await CallModel.findOne({
    status: { $in: ['ringing', 'active'] },
    participantIds: userObjId,
  })
    .sort({ createdAt: -1 })
    .exec();

  if (!call) return null;

  // Check if user declined this specific call
  const part = await CallParticipantModel.findOne({
    callId: call._id,
    userId: userObjId,
  }).lean();
  if (part && (part.inviteStatus === 'declined' || part.inviteStatus === 'left')) {
    return null;
  }

  return buildCallDTO(call);
}

export async function listCallHistory(
  userId: string,
  query: CallHistoryQuery,
): Promise<{ calls: CallDTO[]; total: number; page: number; limit: number }> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const filter: Record<string, unknown> = {
    participantIds: userObjId,
  };

  if (query.scope) filter.scope = query.scope;
  if (query.callType) filter.callType = query.callType;
  if (query.status) filter.status = query.status;

  const skip = (query.page - 1) * query.limit;
  const [calls, total] = await Promise.all([
    CallModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit).exec(),
    CallModel.countDocuments(filter),
  ]);

  const dtos = await Promise.all(calls.map((c) => buildCallDTO(c)));
  return {
    calls: dtos,
    total,
    page: query.page,
    limit: query.limit,
  };
}

export async function issueCallMediaToken(actor: IUser, callId: string): Promise<LiveKitTokenDTO> {
  const actorId = actor._id.toString();
  const call = await CallModel.findById(callId);
  if (!call) {
    throw new AppError(404, 'CALL_NOT_FOUND', 'Call not found');
  }

  const isParticipant = call.participantIds.some((id) => id.toString() === actorId);
  if (!isParticipant) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to join this room');
  }

  if (call.status !== 'ringing' && call.status !== 'active') {
    throw new AppError(409, 'CALL_ENDED', 'Cannot issue a media token for an ended call');
  }

  const part = await CallParticipantModel.findOne({ callId: call._id, userId: actor._id }).lean();
  if (part?.inviteStatus === 'declined') {
    throw new AppError(403, 'FORBIDDEN', 'You declined this call');
  }

  if (call.scope === 'direct') {
    const otherId = call.participantIds.find((id) => id.toString() !== actorId)?.toString();
    if (otherId) {
      await assertNoBlockBetweenUsers(actorId, otherId);
    }
  } else {
    await assertNoBlockBetweenUsers(actorId, call.createdBy.toString());
  }

  return generateParticipantToken({
    roomName: call.roomName,
    userId: actorId,
    userName: actor.name,
    callType: call.callType,
  });
}

export async function handleLiveKitWebhook(
  rawBody: string,
  authHeader: string | undefined,
): Promise<void> {
  const event = await verifyLiveKitWebhook(rawBody, authHeader);
  const roomName = event.room?.name;
  if (!roomName) return;

  const call = await CallModel.findOne({ roomName });
  if (!call || (call.status !== 'ringing' && call.status !== 'active')) {
    return;
  }

  if (event.event === 'room_finished') {
    await finalizeCall(call, call.startedAt ? 'completed' : 'cancelled', 'livekit_room_finished');
  } else if (event.event === 'participant_left' && event.participant?.identity) {
    const leftId = event.participant.identity;
    call.activeParticipantIds = call.activeParticipantIds.filter(
      (id) => id.toString() !== leftId,
    );
    await call.save();
    if (call.scope === 'direct' || call.activeParticipantIds.length === 0) {
      await finalizeCall(
        call,
        call.startedAt ? 'completed' : 'cancelled',
        'livekit_participant_left',
      );
    }
  }
}

export function scheduleCallerDisconnectCheck(userId: string): void {
  const existing = disconnectGraceTimers.get(userId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    disconnectGraceTimers.delete(userId);
    void (async () => {
      if (presenceManager.isOnline(userId)) return;
      const ringingCalls = await CallModel.find({
        createdBy: new mongoose.Types.ObjectId(userId),
        status: 'ringing',
      }).exec();
      for (const call of ringingCalls) {
        await finalizeCall(call, 'cancelled', 'caller_disconnected');
        emitToUsers(
          call.participantIds.map((id) => id.toString()),
          'call:cancelled',
          { callId: call._id.toString(), cancelledBy: userId, call: await buildCallDTO(call) },
        );
      }
    })().catch((err) => {
      logger.error({ err, userId }, 'Caller disconnect cleanup error');
    });
  }, 8000);
  timer.unref();
  disconnectGraceTimers.set(userId, timer);
}

export function cancelDisconnectGraceCheck(userId: string): void {
  const existing = disconnectGraceTimers.get(userId);
  if (existing) {
    clearTimeout(existing);
    disconnectGraceTimers.delete(userId);
  }
}

async function terminateRingingCallsBetween(userAId: string, userBId: string): Promise<void> {
  const idA = new mongoose.Types.ObjectId(userAId);
  const idB = new mongoose.Types.ObjectId(userBId);
  const calls = await CallModel.find({
    status: { $in: ['ringing', 'active'] },
    scope: 'direct',
    participantIds: { $all: [idA, idB] },
  }).exec();

  for (const call of calls) {
    await finalizeCall(call, call.startedAt ? 'completed' : 'declined', 'user_blocked');
  }
}

registerOnUsersBlockedHook(terminateRingingCallsBetween);
