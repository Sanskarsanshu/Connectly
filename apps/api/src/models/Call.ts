import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { CallScope, CallStatus, CallType } from '@connectly/shared';

export interface ICall extends Document {
  _id: Types.ObjectId;
  roomName: string;
  title: string | null;
  createdBy: Types.ObjectId;
  callType: CallType;
  scope: CallScope;
  participantIds: Types.ObjectId[];
  activeParticipantIds: Types.ObjectId[];
  maxParticipants: number;
  status: CallStatus;
  startedAt: Date | null;
  endedAt: Date | null;
  durationSeconds: number | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const callSchema = new Schema<ICall>(
  {
    roomName: {
      type: String,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      default: null,
      trim: true,
      maxlength: 80,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    callType: {
      type: String,
      enum: ['audio', 'video'],
      required: true,
    },
    scope: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
    },
    participantIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      required: true,
      index: true,
    },
    activeParticipantIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    maxParticipants: {
      type: Number,
      required: true,
      default: 8,
    },
    status: {
      type: String,
      enum: ['ringing', 'active', 'completed', 'missed', 'declined', 'cancelled', 'failed'],
      required: true,
      default: 'ringing',
      index: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationSeconds: {
      type: Number,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

callSchema.index({ participantIds: 1, createdAt: -1 });
callSchema.index({ status: 1, createdAt: 1 });
callSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const CallModel = mongoose.model<ICall>('Call', callSchema);
