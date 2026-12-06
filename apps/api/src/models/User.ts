import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type {
  NotificationSettings,
  PrivacySettings,
  PublicUser,
  SelfUser,
  UserRole,
  UserStatus,
} from '@connectly/shared';

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  lastSeenAt: Date | null;
  privacySettings: PrivacySettings;
  notificationSettings: NotificationSettings;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
      index: true,
    },
    lastSeenAt: {
      type: Date,
      default: null,
    },
    privacySettings: {
      showOnlineStatus: { type: Boolean, default: true },
      searchableByName: { type: Boolean, default: true },
    },
    notificationSettings: {
      inAppEnabled: { type: Boolean, default: true },
      browserEnabled: { type: Boolean, default: false },
      soundEnabled: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
  },
);

userSchema.index({ name: 1, status: 1 });

export const UserModel = mongoose.model<IUser>('User', userSchema);

export function toPublicUser(
  user: Pick<
    IUser,
    '_id' | 'name' | 'avatarUrl' | 'status' | 'lastSeenAt' | 'privacySettings'
  >,
  options?: { isOnline?: boolean; respectVisibility?: boolean },
): PublicUser {
  const showOnline =
    options?.respectVisibility === false ? true : Boolean(user.privacySettings?.showOnlineStatus);

  return {
    id: user._id.toString(),
    name: user.status === 'deleted' ? 'Deleted User' : user.name,
    avatarUrl: user.status === 'deleted' ? null : (user.avatarUrl ?? null),
    status: user.status,
    isOnline: showOnline ? Boolean(options?.isOnline) : false,
    lastSeenAt: showOnline && user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
  };
}

export function toSelfUser(user: IUser, isOnline = true): SelfUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    role: user.role,
    status: user.status,
    isOnline,
    lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
    privacySettings: {
      showOnlineStatus: user.privacySettings?.showOnlineStatus ?? true,
      searchableByName: user.privacySettings?.searchableByName ?? true,
    },
    notificationSettings: {
      inAppEnabled: user.notificationSettings?.inAppEnabled ?? true,
      browserEnabled: user.notificationSettings?.browserEnabled ?? false,
      soundEnabled: user.notificationSettings?.soundEnabled ?? true,
    },
    createdAt: user.createdAt.toISOString(),
  };
}
