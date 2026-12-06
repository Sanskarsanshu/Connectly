import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import type { UpdateProfileInput, UserSearchResult } from '@connectly/shared';
import { AppError } from '../../middleware/errorHandler.js';
import {
  getCanonicalPair,
  mapRelationshipForViewer,
  RelationshipModel,
  type IRelationship,
} from '../../models/Relationship.js';
import { MessageModel } from '../../models/Message.js';
import { SessionModel } from '../../models/Session.js';
import { toPublicUser, toSelfUser, UserModel, type IUser } from '../../models/User.js';
import { presenceManager } from '../../realtime/presenceManager.js';
import { disconnectUserSockets, emitToUser } from '../../realtime/socketEmitter.js';

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchUsers(viewerId: string, query: string): Promise<UserSearchResult[]> {
  const normalized = query.trim();
  const escaped = escapeRegex(normalized);
  const viewerObjId = new mongoose.Types.ObjectId(viewerId);
  const lowerEmail = normalized.toLowerCase();

  // Find users where either exact email matches OR (searchableByName is true and name matches)
  const candidates = await UserModel.find({
    _id: { $ne: viewerObjId },
    status: 'active',
    $or: [
      { email: lowerEmail },
      {
        'privacySettings.searchableByName': true,
        name: { $regex: escaped, $options: 'i' },
      },
    ],
  })
    .limit(30)
    .exec();

  if (candidates.length === 0) return [];

  const candidateIds = candidates.map((c) => c._id);
  const relationships = await RelationshipModel.find({
    $or: [
      { userA: viewerObjId, userB: { $in: candidateIds } },
      { userB: viewerObjId, userA: { $in: candidateIds } },
    ],
  }).exec();

  const relMap = new Map<string, IRelationship>();
  for (const rel of relationships) {
    const otherId =
      rel.userA.toString() === viewerId ? rel.userB.toString() : rel.userA.toString();
    relMap.set(otherId, rel);
  }

  const results: UserSearchResult[] = [];
  for (const candidate of candidates) {
    const rel = relMap.get(candidate._id.toString());
    const state = mapRelationshipForViewer(rel, viewerId);

    // Never expose blocked users in search results
    if (state === 'blocked') continue;

    // Only expose online status to accepted contacts in search
    const canSeeOnline = state === 'accepted';
    const pub = toPublicUser(candidate, {
      isOnline: canSeeOnline ? presenceManager.isOnline(candidate._id.toString()) : false,
      respectVisibility: canSeeOnline,
    });

    results.push({
      ...pub,
      isOnline: canSeeOnline ? pub.isOnline : undefined,
      lastSeenAt: canSeeOnline ? pub.lastSeenAt : null,
      relationshipState: state,
      relationshipId: rel ? rel._id.toString() : null,
    });

    if (results.length >= 20) break;
  }

  return results;
}

export async function getAcceptedContactIds(userId: string): Promise<string[]> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const rels = await RelationshipModel.find({
    status: 'accepted',
    $or: [{ userA: userObjId }, { userB: userObjId }],
  })
    .select('userA userB')
    .lean();

  return rels.map((rel) =>
    rel.userA.toString() === userId ? rel.userB.toString() : rel.userA.toString(),
  );
}

export async function updateMyProfile(user: IUser, input: UpdateProfileInput) {
  const previousVisibility = user.privacySettings.showOnlineStatus;

  if (input.name !== undefined) {
    user.name = input.name;
  }
  if (input.avatarUrl !== undefined) {
    user.avatarUrl = input.avatarUrl === '' ? null : input.avatarUrl;
  }
  if (input.privacySettings) {
    user.privacySettings = {
      ...user.privacySettings,
      ...input.privacySettings,
    };
  }
  if (input.notificationSettings) {
    user.notificationSettings = {
      ...user.notificationSettings,
      ...input.notificationSettings,
    };
  }

  await user.save();

  if (
    input.privacySettings?.showOnlineStatus !== undefined &&
    input.privacySettings.showOnlineStatus !== previousVisibility
  ) {
    const contactIds = await getAcceptedContactIds(user._id.toString());
    const isNowVisibleOnline =
      user.privacySettings.showOnlineStatus && presenceManager.isOnline(user._id.toString());
    for (const cid of contactIds) {
      emitToUser(cid, 'presence:update', {
        userId: user._id.toString(),
        isOnline: isNowVisibleOnline,
        lastSeenAt:
          user.privacySettings.showOnlineStatus && user.lastSeenAt
            ? user.lastSeenAt.toISOString()
            : null,
      });
    }
  }

  return toSelfUser(user, presenceManager.isOnline(user._id.toString()));
}

export async function deleteMyAccount(userId: string, password: string): Promise<void> {
  const user = await UserModel.findById(userId).select('+passwordHash');
  if (!user || user.status !== 'active') {
    throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const contactIds = await getAcceptedContactIds(userId);

  user.status = 'deleted';
  user.name = 'Deleted User';
  user.email = `deleted_${user._id.toString()}@anonymized.local`;
  user.avatarUrl = null;
  user.privacySettings = { showOnlineStatus: false, searchableByName: false };
  user.lastSeenAt = null;
  await user.save();

  await SessionModel.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  await RelationshipModel.deleteMany({
    $or: [{ userA: user._id }, { userB: user._id }],
  });

  await MessageModel.deleteMany({
    $or: [{ senderId: user._id }, { recipientId: user._id }],
  });

  for (const cid of contactIds) {
    emitToUser(cid, 'contact:updated', {
      userId,
      state: 'none',
      relationshipId: null,
    });
  }

  await disconnectUserSockets(userId);
}

export async function getRelationshipBetween(
  userId1: string,
  userId2: string,
): Promise<IRelationship | null> {
  const { userA, userB } = getCanonicalPair(userId1, userId2);
  return RelationshipModel.findOne({ userA, userB }).exec();
}
