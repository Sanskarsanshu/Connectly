import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { ChatMessageDTO } from '@connectly/shared';
import { getCanonicalPair } from './Relationship.js';

export interface IMessage extends Document {
  _id: Types.ObjectId;
  conversationKey: string;
  senderId: Types.ObjectId;
  recipientId: Types.ObjectId;
  body: string;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    conversationKey: {
      type: String,
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

messageSchema.index({ conversationKey: 1, createdAt: -1 });
messageSchema.index({ recipientId: 1, readAt: 1 });

export const MessageModel = mongoose.model<IMessage>('Message', messageSchema);

export function getConversationKey(
  id1: string | Types.ObjectId,
  id2: string | Types.ObjectId,
): string {
  const { userA, userB } = getCanonicalPair(id1, id2);
  return `${userA.toString()}_${userB.toString()}`;
}

export function toChatMessageDTO(doc: IMessage): ChatMessageDTO {
  return {
    id: doc._id.toString(),
    conversationKey: doc.conversationKey,
    senderId: doc.senderId.toString(),
    recipientId: doc.recipientId.toString(),
    body: doc.body,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}
