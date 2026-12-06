import mongoose from 'mongoose';
import type {
  BlockedUserItem,
  ContactRequestItem,
  ContactSummary,
} from '@connectly/shared';
import { AppError } from '../../middleware/errorHandler.js';
import {
  getCanonicalPair,
  RelationshipModel,
} from '../../models/Relationship.js';
import { toPublicUser, UserModel, type IUser } from '../../models/User.js';
import { presenceManager } from '../../realtime/presenceManager.js';
import { emitToUser } from '../../realtime/socketEmitter.js';

type BlockHook = (userAId: string, userBId: string) => Promise<void>;
let onUsersBlockedHook: BlockHook | null = null;

export function registerOnUsersBlockedHook(hook: BlockHook): void {
  onUsersBlockedHook = hook;
}

export async function listAcceptedContacts(userId: string): Promise<ContactSummary[]> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const rels = await RelationshipModel.find({
    status: 'accepted',
    $or: [{ userA: userObjId }, { userB: userObjId }],
  })
    .sort({ updatedAt: -1 })
    .exec();

  if (rels.length === 0) return [];

  const otherIds = rels.map((rel) =>
    rel.userA.toString() === userId ? rel.userB : rel.userA,
  );
  const users = await UserModel.find({
    _id: { $in: otherIds },
    status: 'active',
  }).exec();
  const userMap = new Map<string, IUser>(users.map((u) => [u._id.toString(), u]));

  const contacts: ContactSummary[] = [];
  for (const rel of rels) {
    const otherId =
      rel.userA.toString() === userId ? rel.userB.toString() : rel.userA.toString();
    const other = userMap.get(otherId);
    if (!other) continue;

    const pub = toPublicUser(other, {
      isOnline: presenceManager.isOnline(otherId),
      respectVisibility: true,
    });

    contacts.push({
      ...pub,
      isOnline: Boolean(pub.isOnline),
      relationshipId: rel._id.toString(),
      since: rel.updatedAt.toISOString(),
    });
  }

  return contacts;
}

export async function listContactRequests(userId: string): Promise<{
  incoming: ContactRequestItem[];
  outgoing: ContactRequestItem[];
}> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const rels = await RelationshipModel.find({
    status: 'pending',
    $or: [{ requesterId: userObjId }, { recipientId: userObjId }],
  })
    .sort({ createdAt: -1 })
    .exec();

  if (rels.length === 0) return { incoming: [], outgoing: [] };

  const otherIds = rels.map((rel) =>
    rel.requesterId.toString() === userId ? rel.recipientId : rel.requesterId,
  );
  const users = await UserModel.find({
    _id: { $in: otherIds },
    status: 'active',
  }).exec();
  const userMap = new Map<string, IUser>(users.map((u) => [u._id.toString(), u]));

  const incoming: ContactRequestItem[] = [];
  const outgoing: ContactRequestItem[] = [];

  for (const rel of rels) {
    const isOutgoing = rel.requesterId.toString() === userId;
    const otherId = isOutgoing ? rel.recipientId.toString() : rel.requesterId.toString();
    const other = userMap.get(otherId);
    if (!other) continue;

    const item: ContactRequestItem = {
      id: rel._id.toString(),
      direction: isOutgoing ? 'outgoing' : 'incoming',
      user: toPublicUser(other, { isOnline: false, respectVisibility: false }),
      createdAt: rel.createdAt.toISOString(),
    };

    if (isOutgoing) {
      outgoing.push(item);
    } else {
      incoming.push(item);
    }
  }

  return { incoming, outgoing };
}

export async function listBlockedUsers(userId: string): Promise<BlockedUserItem[]> {
  const userObjId = new mongoose.Types.ObjectId(userId);
  const rels = await RelationshipModel.find({
    status: 'blocked',
    blockedBy: userObjId,
  })
    .sort({ updatedAt: -1 })
    .exec();

  if (rels.length === 0) return [];

  const otherIds = rels.map((rel) =>
    rel.userA.toString() === userId ? rel.userB : rel.userA,
  );
  const users = await UserModel.find({
    _id: { $in: otherIds },
    status: { $ne: 'deleted' },
  }).exec();
  const userMap = new Map<string, IUser>(users.map((u) => [u._id.toString(), u]));

  const blocked: BlockedUserItem[] = [];
  for (const rel of rels) {
    const otherId =
      rel.userA.toString() === userId ? rel.userB.toString() : rel.userA.toString();
    const other = userMap.get(otherId);
    if (!other) continue;
    blocked.push({
      user: toPublicUser(other, { isOnline: false, respectVisibility: false }),
      blockedAt: rel.updatedAt.toISOString(),
    });
  }
  return blocked;
}

export async function sendContactRequest(requester: IUser, recipientId: string) {
  const requesterId = requester._id.toString();
  if (requesterId === recipientId) {
    throw new AppError(400, 'SELF_REQUEST', 'You cannot send a contact request to yourself');
  }

  const recipient = await UserModel.findById(recipientId);
  if (!recipient || recipient.status !== 'active') {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const { userA, userB } = getCanonicalPair(requesterId, recipientId);
  const existing = await RelationshipModel.findOne({ userA, userB });

  if (existing) {
    if (existing.status === 'blocked') {
      throw new AppError(403, 'BLOCKED', 'Contact request cannot be sent to this user');
    }
    if (existing.status === 'accepted') {
      throw new AppError(409, 'ALREADY_CONTACTS', 'You are already contacts with this user');
    }
    if (existing.status === 'pending') {
      if (existing.requesterId.toString() === requesterId) {
        throw new AppError(409, 'REQUEST_EXISTS', 'Contact request is already pending');
      }
      throw new AppError(
        409,
        'INCOMING_REQUEST_EXISTS',
        'This user has already sent you a contact request. Accept it in your incoming requests.',
      );
    }
  }

  const rel = await RelationshipModel.create({
    userA,
    userB,
    requesterId: requester._id,
    recipientId: recipient._id,
    status: 'pending',
    blockedBy: null,
  });

  const requestForRecipient: ContactRequestItem = {
    id: rel._id.toString(),
    direction: 'incoming',
    user: toPublicUser(requester, { isOnline: false, respectVisibility: false }),
    createdAt: rel.createdAt.toISOString(),
  };

  emitToUser(recipientId, 'contact:request', { request: requestForRecipient });
  emitToUser(recipientId, 'notification:new', {
    id: `contact-req-${rel._id.toString()}`,
    type: 'contact',
    title: 'New contact request',
    body: `${requester.name} wants to connect with you.`,
    createdAt: new Date().toISOString(),
  });

  return {
    id: rel._id.toString(),
    direction: 'outgoing' as const,
    user: toPublicUser(recipient, { isOnline: false, respectVisibility: false }),
    createdAt: rel.createdAt.toISOString(),
  };
}

export async function respondToContactRequest(
  actor: IUser,
  requestId: string,
  action: 'accept' | 'reject' | 'cancel',
) {
  const actorId = actor._id.toString();
  const rel = await RelationshipModel.findById(requestId);
  if (!rel) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Contact request not found');
  }

  if (rel.status !== 'pending') {
    throw new AppError(409, 'INVALID_STATE', 'This contact request is no longer pending');
  }

  const isRequester = rel.requesterId.toString() === actorId;
  const isRecipient = rel.recipientId.toString() === actorId;

  if (!isRequester && !isRecipient) {
    throw new AppError(403, 'FORBIDDEN', 'You are not part of this contact request');
  }

  if ((action === 'accept' || action === 'reject') && !isRecipient) {
    throw new AppError(403, 'FORBIDDEN', 'Only the recipient can accept or reject this request');
  }

  if (action === 'cancel' && !isRequester) {
    throw new AppError(403, 'FORBIDDEN', 'Only the sender can cancel this request');
  }

  const otherId = isRequester ? rel.recipientId.toString() : rel.requesterId.toString();

  if (action === 'accept') {
    const otherUser = await UserModel.findById(otherId);
    if (!otherUser || otherUser.status !== 'active') {
      await rel.deleteOne();
      throw new AppError(404, 'USER_NOT_FOUND', 'User is no longer active');
    }

    rel.status = 'accepted';
    await rel.save();

    emitToUser(otherId, 'contact:updated', {
      userId: actorId,
      state: 'accepted',
      relationshipId: rel._id.toString(),
    });
    emitToUser(otherId, 'notification:new', {
      id: `contact-acc-${rel._id.toString()}`,
      type: 'contact',
      title: 'Contact request accepted',
      body: `${actor.name} accepted your contact request.`,
      createdAt: new Date().toISOString(),
    });
    emitToUser(actorId, 'contact:updated', {
      userId: otherId,
      state: 'accepted',
      relationshipId: rel._id.toString(),
    });

    return { status: 'accepted' as const, relationshipId: rel._id.toString() };
  }

  // reject or cancel removes the pending request so state returns to 'none'
  await rel.deleteOne();

  emitToUser(otherId, 'contact:updated', {
    userId: actorId,
    state: 'none',
    relationshipId: null,
  });
  emitToUser(actorId, 'contact:updated', {
    userId: otherId,
    state: 'none',
    relationshipId: null,
  });

  return { status: action === 'reject' ? ('rejected' as const) : ('cancelled' as const) };
}

export async function removeContact(actorId: string, targetUserId: string): Promise<void> {
  if (actorId === targetUserId) {
    throw new AppError(400, 'INVALID_TARGET', 'Invalid target user');
  }

  const { userA, userB } = getCanonicalPair(actorId, targetUserId);
  const rel = await RelationshipModel.findOne({ userA, userB, status: 'accepted' });
  if (!rel) {
    throw new AppError(404, 'CONTACT_NOT_FOUND', 'Accepted contact relationship not found');
  }

  await rel.deleteOne();

  emitToUser(targetUserId, 'contact:updated', {
    userId: actorId,
    state: 'none',
    relationshipId: null,
  });
  emitToUser(actorId, 'contact:updated', {
    userId: targetUserId,
    state: 'none',
    relationshipId: null,
  });
}

export async function blockUser(actor: IUser, targetUserId: string): Promise<void> {
  const actorId = actor._id.toString();
  if (actorId === targetUserId) {
    throw new AppError(400, 'SELF_BLOCK', 'You cannot block yourself');
  }

  const target = await UserModel.findById(targetUserId);
  if (!target || target.status === 'deleted') {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const { userA, userB } = getCanonicalPair(actorId, targetUserId);
  const existing = await RelationshipModel.findOne({ userA, userB });

  if (existing) {
    if (existing.status === 'blocked' && existing.blockedBy?.toString() !== actorId) {
      // Both users effectively blocked or other blocked first; keep blocked state without stealing blocker ownership
      return;
    }
    existing.status = 'blocked';
    existing.blockedBy = actor._id;
    await existing.save();
  } else {
    await RelationshipModel.create({
      userA,
      userB,
      requesterId: actor._id,
      recipientId: target._id,
      status: 'blocked',
      blockedBy: actor._id,
    });
  }

  if (onUsersBlockedHook) {
    await onUsersBlockedHook(actorId, targetUserId);
  }

  emitToUser(targetUserId, 'contact:updated', {
    userId: actorId,
    state: 'blocked',
    relationshipId: null,
  });
  emitToUser(actorId, 'contact:updated', {
    userId: targetUserId,
    state: 'blocked',
    relationshipId: null,
  });
}

export async function unblockUser(actorId: string, targetUserId: string): Promise<void> {
  if (actorId === targetUserId) {
    throw new AppError(400, 'INVALID_TARGET', 'Invalid target user');
  }

  const { userA, userB } = getCanonicalPair(actorId, targetUserId);
  const existing = await RelationshipModel.findOne({ userA, userB, status: 'blocked' });
  if (!existing) {
    throw new AppError(404, 'BLOCK_NOT_FOUND', 'Block record not found');
  }

  if (existing.blockedBy?.toString() !== actorId) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot remove a block placed by another user');
  }

  await existing.deleteOne();

  emitToUser(targetUserId, 'contact:updated', {
    userId: actorId,
    state: 'none',
    relationshipId: null,
  });
  emitToUser(actorId, 'contact:updated', {
    userId: targetUserId,
    state: 'none',
    relationshipId: null,
  });
}
