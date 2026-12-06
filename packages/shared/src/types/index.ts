export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'deleted';

export type RelationshipState =
  | 'none'
  | 'pending_outgoing'
  | 'pending_incoming'
  | 'accepted'
  | 'blocked';

export type CallType = 'audio' | 'video';
export type CallScope = 'direct' | 'group';
export type CallStatus =
  | 'ringing'
  | 'active'
  | 'completed'
  | 'missed'
  | 'declined'
  | 'cancelled'
  | 'failed';

export type ParticipantInviteStatus =
  | 'invited'
  | 'accepted'
  | 'declined'
  | 'joined'
  | 'left'
  | 'missed';

export interface PrivacySettings {
  showOnlineStatus: boolean;
  searchableByName: boolean;
}

export interface NotificationSettings {
  inAppEnabled: boolean;
  browserEnabled: boolean;
  soundEnabled: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  status: UserStatus;
  isOnline?: boolean;
  lastSeenAt: string | null;
}

export interface SelfUser extends PublicUser {
  email: string;
  role: UserRole;
  privacySettings: PrivacySettings;
  notificationSettings: NotificationSettings;
  createdAt: string;
}

export interface AppCapabilities {
  mediaConfigured: boolean;
  maxGroupParticipants: number;
  livekitUrl: string | null;
}

export interface UserSearchResult extends PublicUser {
  relationshipState: RelationshipState;
  relationshipId: string | null;
}

export interface ContactSummary extends PublicUser {
  relationshipId: string;
  since: string;
  isOnline: boolean;
}

export interface ContactRequestItem {
  id: string;
  direction: 'incoming' | 'outgoing';
  user: PublicUser;
  createdAt: string;
}

export interface BlockedUserItem {
  user: PublicUser;
  blockedAt: string;
}

export interface CallParticipantDTO {
  userId: string;
  user: PublicUser;
  role: 'host' | 'participant';
  inviteStatus: ParticipantInviteStatus;
  joinedAt: string | null;
  leftAt: string | null;
}

export interface CallDTO {
  id: string;
  roomName: string;
  title: string | null;
  createdBy: string;
  callType: CallType;
  scope: CallScope;
  status: CallStatus;
  maxParticipants: number;
  participants: CallParticipantDTO[];
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  createdAt: string;
}

export interface LiveKitTokenDTO {
  token: string;
  livekitUrl: string;
  roomName: string;
  expiresAt: string;
}

export interface ChatMessageDTO {
  id: string;
  conversationKey: string;
  senderId: string;
  recipientId: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface ChatConversationSummary {
  peer: ContactSummary;
  lastMessage: ChatMessageDTO | null;
  unreadCount: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  requestId?: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export interface ServerToClientEvents {
  'presence:update': (payload: {
    userId: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  }) => void;
  'contact:request': (payload: { request: ContactRequestItem }) => void;
  'contact:updated': (payload: {
    userId: string;
    state: RelationshipState;
    relationshipId: string | null;
  }) => void;
  'call:incoming': (payload: { call: CallDTO; caller: PublicUser }) => void;
  'call:ringing': (payload: { call: CallDTO }) => void;
  'call:accepted': (payload: { callId: string; userId: string; call: CallDTO }) => void;
  'call:declined': (payload: { callId: string; userId: string; call: CallDTO }) => void;
  'call:cancelled': (payload: { callId: string; cancelledBy: string; call: CallDTO }) => void;
  'call:ended': (payload: { callId: string; reason: string; call: CallDTO }) => void;
  'call:participant-joined': (payload: { callId: string; user: PublicUser; call: CallDTO }) => void;
  'call:participant-left': (payload: { callId: string; userId: string; call: CallDTO }) => void;
  'notification:new': (payload: {
    id: string;
    type: 'info' | 'contact' | 'call' | 'chat';
    title: string;
    body: string;
    createdAt: string;
  }) => void;
  'chat:message': (payload: { message: ChatMessageDTO; sender: PublicUser }) => void;
  'chat:read': (payload: {
    conversationKey: string;
    readerId: string;
    peerId: string;
    readAt: string;
  }) => void;
  'chat:typing': (payload: { userId: string; isTyping: boolean }) => void;
}

export interface ClientToServerEvents {
  'presence:heartbeat': () => void;
  'presence:set-visibility': (payload: { showOnlineStatus: boolean }) => void;
  'call:invite': (
    payload: {
      scope: CallScope;
      callType: CallType;
      recipientId?: string;
      participantIds?: string[];
      title?: string;
    },
    ack?: (res: { ok: boolean; call?: CallDTO; error?: string }) => void,
  ) => void;
  'call:respond': (
    payload: { callId: string; action: 'accept' | 'decline' },
    ack?: (res: { ok: boolean; call?: CallDTO; error?: string }) => void,
  ) => void;
  'call:cancel': (
    payload: { callId: string },
    ack?: (res: { ok: boolean; call?: CallDTO; error?: string }) => void,
  ) => void;
  'call:leave': (
    payload: { callId: string },
    ack?: (res: { ok: boolean; call?: CallDTO; error?: string }) => void,
  ) => void;
  'chat:typing': (payload: { recipientId: string; isTyping: boolean }) => void;
}
