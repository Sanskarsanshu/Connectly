import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { RelationshipState } from '@connectly/shared';

export type StoredRelationshipStatus = 'pending' | 'accepted' | 'blocked';

export interface IRelationship extends Document {
  _id: Types.ObjectId;
  userA: Types.ObjectId;
  userB: Types.ObjectId;
  requesterId: Types.ObjectId;
  recipientId: Types.ObjectId;
  status: StoredRelationshipStatus;
  blockedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const relationshipSchema = new Schema<IRelationship>(
  {
    userA: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userB: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requesterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'blocked'],
      required: true,
      index: true,
    },
    blockedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Canonical pair unique constraint prevents duplicate relationships in opposite directions
relationshipSchema.index({ userA: 1, userB: 1 }, { unique: true });
relationshipSchema.index({ requesterId: 1, status: 1 });
relationshipSchema.index({ recipientId: 1, status: 1 });

export const RelationshipModel = mongoose.model<IRelationship>('Relationship', relationshipSchema);

export function getCanonicalPair(
  id1: string | Types.ObjectId,
  id2: string | Types.ObjectId,
): { userA: Types.ObjectId; userB: Types.ObjectId } {
  const s1 = id1.toString();
  const s2 = id2.toString();
  const [first, second] = s1 < s2 ? [s1, s2] : [s2, s1];
  return {
    userA: new mongoose.Types.ObjectId(first),
    userB: new mongoose.Types.ObjectId(second),
  };
}

export function mapRelationshipForViewer(
  rel: IRelationship | null | undefined,
  viewerId: string,
): RelationshipState {
  if (!rel) return 'none';
  if (rel.status === 'accepted') return 'accepted';
  if (rel.status === 'blocked') return 'blocked';
  if (rel.status === 'pending') {
    return rel.requesterId.toString() === viewerId ? 'pending_outgoing' : 'pending_incoming';
  }
  return 'none';
}
