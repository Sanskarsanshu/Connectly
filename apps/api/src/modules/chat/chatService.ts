import mongoose from 'mongoose';
import type {
  ChatConversationSummary,
  ChatMessageDTO,
  ChatMessagesQuery,
} from '@connectly/shared';
import { AppError } from '../../middleware/errorHandler.js';
import {
  getConversationKey,
  MessageModel,
  toChatMessageDTO,
} from '../../models/Message.js';
import { getCanonicalPair, RelationshipModel } from '../../models/Relationship.js';
import { toPublicUser, UserModel, type IUser } from '../../models/User.js';
import { presenceManager } from '../../realtime/presenceManager.js';
import { emitToUser } from '../../realtime/socketEmitter.js';
import { listAcceptedContacts } from '../contacts/contactsService.js';

async function assertCanChat(actorId: string, peerId: string): Promise<IUser> {
  if (actorId === peerId) {
    throw new AppError(400, 'SELF_CHAT', 'You cannot chat with yourself');
  }

  const peer = await UserModel.findById(peerId);
  if (!peer || peer.status !== 'active') {
    throw new AppError(404, 'USER_NOT_FOUND', 'Contact user not found');
  }

  const { userA, userB } = getCanonicalPair(actorId, peerId);
  const rel = await RelationshipModel.findOne({ userA, userB }).lean();

  if (!rel) {
    throw new AppError(
      403,
      'NOT_A_CONTACT',
      'You can only chat with users who have accepted your contact request',
    );
  }
  if (rel.status === 'blocked') {
    throw new AppError(403, 'BLOCKED', 'Messaging is not permitted between blocked users');
  }
  if (rel.status !== 'accepted') {
    throw new AppError(
      403,
      'NOT_A_CONTACT',
      'Contact request must be accepted before chatting',
    );
  }

  return peer;
}

export async function listConversations(userId: string): Promise<{
  conversations: ChatConversationSummary[];
  totalUnread: number;
}> {
  const contacts = await listAcceptedContacts(userId);
  if (contacts.length === 0) {
    return { conversations: [], totalUnread: 0 };
  }

  const keys = contacts.map((c) => getConversationKey(userId, c.id));
  const userObjId = new mongoose.Types.ObjectId(userId);

  const [lastMessages, unreadCounts] = await Promise.all([
    MessageModel.aggregate<{ _id: string; doc: mongoose.Document }>([
      { $match: { conversationKey: { $in: keys } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$conversationKey', doc: { $first: '$$ROOT' } } },
    ]),
    MessageModel.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          conversationKey: { $in: keys },
          recipientId: userObjId,
          readAt: null,
        },
      },
      { $group: { _id: '$conversationKey', count: { $sum: 1 } } },
    ]),
  ]);

  const lastMsgMap = new Map<string, ChatMessageDTO>();
  for (const entry of lastMessages) {
    const raw = entry.doc as unknown as {
      _id: mongoose.Types.ObjectId;
      conversationKey: string;
      senderId: mongoose.Types.ObjectId;
      recipientId: mongoose.Types.ObjectId;
      body: string;
      readAt: Date | null;
      createdAt: Date;
    };
    lastMsgMap.set(entry._id, {
      id: raw._id.toString(),
      conversationKey: raw.conversationKey,
      senderId: raw.senderId.toString(),
      recipientId: raw.recipientId.toString(),
      body: raw.body,
      readAt: raw.readAt ? new Date(raw.readAt).toISOString() : null,
      createdAt: new Date(raw.createdAt).toISOString(),
    });
  }

  const unreadMap = new Map<string, number>();
  let totalUnread = 0;
  for (const entry of unreadCounts) {
    unreadMap.set(entry._id, entry.count);
    totalUnread += entry.count;
  }

  const conversations: ChatConversationSummary[] = contacts.map((peer) => {
    const key = getConversationKey(userId, peer.id);
    return {
      peer,
      lastMessage: lastMsgMap.get(key) ?? null,
      unreadCount: unreadMap.get(key) ?? 0,
    };
  });

  conversations.sort((a, b) => {
    const tA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const tB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
    if (tA !== tB) return tB - tA;
    return a.peer.name.localeCompare(b.peer.name);
  });

  return { conversations, totalUnread };
}

export async function listMessages(
  actorId: string,
  peerId: string,
  query: ChatMessagesQuery,
): Promise<{ messages: ChatMessageDTO[]; hasMore: boolean }> {
  await assertCanChat(actorId, peerId);

  const conversationKey = getConversationKey(actorId, peerId);
  const filter: Record<string, unknown> = { conversationKey };
  if (query.before) {
    filter.createdAt = { $lt: new Date(query.before) };
  }

  const docs = await MessageModel.find(filter)
    .sort({ createdAt: -1 })
    .limit(query.limit + 1)
    .exec();

  const hasMore = docs.length > query.limit;
  const pageDocs = hasMore ? docs.slice(0, query.limit) : docs;
  const messages = pageDocs.reverse().map(toChatMessageDTO);

  return { messages, hasMore };
}

export async function sendMessage(
  sender: IUser,
  recipientId: string,
  body: string,
): Promise<ChatMessageDTO> {
  const senderId = sender._id.toString();
  const recipient = await assertCanChat(senderId, recipientId);

  const conversationKey = getConversationKey(senderId, recipientId);
  const doc = await MessageModel.create({
    conversationKey,
    senderId: sender._id,
    recipientId: recipient._id,
    body,
    readAt: null,
  });

  const message = toChatMessageDTO(doc);
  const senderPub = toPublicUser(sender, {
    isOnline: presenceManager.isOnline(senderId),
    respectVisibility: true,
  });

  emitToUser(recipientId, 'chat:message', { message, sender: senderPub });
  emitToUser(senderId, 'chat:message', { message, sender: senderPub });

  const preview = body.length > 80 ? `${body.slice(0, 77)}...` : body;
  emitToUser(recipientId, 'notification:new', {
    id: `chat-${message.id}`,
    type: 'chat',
    title: `New message from ${sender.name}`,
    body: preview,
    createdAt: message.createdAt,
  });

  return message;
}

export async function markConversationRead(
  actorId: string,
  peerId: string,
): Promise<{ updatedCount: number; readAt: string }> {
  await assertCanChat(actorId, peerId);

  const conversationKey = getConversationKey(actorId, peerId);
  const now = new Date();

  const result = await MessageModel.updateMany(
    {
      conversationKey,
      senderId: new mongoose.Types.ObjectId(peerId),
      recipientId: new mongoose.Types.ObjectId(actorId),
      readAt: null,
    },
    { $set: { readAt: now } },
  );

  const readAt = now.toISOString();
  if (result.modifiedCount > 0) {
    emitToUser(peerId, 'chat:read', {
      conversationKey,
      readerId: actorId,
      peerId,
      readAt,
    });
    emitToUser(actorId, 'chat:read', {
      conversationKey,
      readerId: actorId,
      peerId,
      readAt,
    });
  }

  return { updatedCount: result.modifiedCount, readAt };
}
