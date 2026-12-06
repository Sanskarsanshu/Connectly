import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { ParticipantInviteStatus } from '@connectly/shared';

export interface ICallParticipant extends Document {
  _id: Types.ObjectId;
  callId: Types.ObjectId;
  userId: Types.ObjectId;
  role: 'host' | 'participant';
  inviteStatus: ParticipantInviteStatus;
  joinedAt: Date | null;
  leftAt: Date | null;
  finalStatus: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const callParticipantSchema = new Schema<ICallParticipant>(
  {
    callId: {
      type: Schema.Types.ObjectId,
      ref: 'Call',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['host', 'participant'],
      required: true,
      default: 'participant',
    },
    inviteStatus: {
      type: String,
      enum: ['invited', 'accepted', 'declined', 'joined', 'left', 'missed'],
      required: true,
      default: 'invited',
    },
    joinedAt: {
      type: Date,
      default: null,
    },
    leftAt: {
      type: Date,
      default: null,
    },
    finalStatus: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

callParticipantSchema.index({ callId: 1, userId: 1 }, { unique: true });
callParticipantSchema.index({ userId: 1, createdAt: -1 });

export const CallParticipantModel = mongoose.model<ICallParticipant>(
  'CallParticipant',
  callParticipantSchema,
);
