import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { SessionModel } from '../../models/Session.js';
import { UserModel, type IUser } from '../../models/User.js';
import { AppError } from '../../middleware/errorHandler.js';
import {
  generateOpaqueToken,
  REFRESH_TOKEN_TTL_SECONDS,
  sha256Hex,
} from '../../utils/cookies.js';
import { signAccessToken } from '../../utils/tokens.js';

export interface AuthSessionResult {
  user: IUser;
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
}

async function issueSessionForUser(user: IUser, userAgent?: string): Promise<AuthSessionResult> {
  const refreshToken = generateOpaqueToken(32);
  const csrfToken = generateOpaqueToken(24);

  const session = await SessionModel.create({
    userId: user._id,
    tokenHash: sha256Hex(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    userAgent: userAgent ? userAgent.slice(0, 256) : null,
  });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    sessionId: session._id.toString(),
  });

  return { user, accessToken, refreshToken, csrfToken };
}

export async function registerUser(
  input: { name: string; email: string; password: string },
  userAgent?: string,
): Promise<AuthSessionResult> {
  const existing = await UserModel.findOne({ email: input.email }).select('_id').lean();
  if (existing) {
    throw new AppError(
      409,
      'REGISTRATION_CONFLICT',
      'Unable to complete registration with those details. Try signing in or using another email.',
    );
  }

  const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash,
    lastSeenAt: new Date(),
  });

  return issueSessionForUser(user, userAgent);
}

export async function loginUser(
  input: { email: string; password: string },
  userAgent?: string,
): Promise<AuthSessionResult> {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');

  // Constant-time-ish dummy comparison when user doesn't exist
  if (!user || user.status !== 'active') {
    await bcrypt.compare(
      input.password,
      '$2a$12$C6UzMDM.H6dfI/f/IKcEeO6q8xQ2eX1N8M5qN8p9sQ2rR8uY5wG7K',
    );
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  user.lastSeenAt = new Date();
  await user.save();

  return issueSessionForUser(user, userAgent);
}

export async function refreshUserSession(
  rawRefreshToken: string | undefined,
  userAgent?: string,
): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'REFRESH_MISSING', 'Refresh token is missing');
  }

  const tokenHash = sha256Hex(rawRefreshToken);
  const session = await SessionModel.findOne({ tokenHash });

  if (!session) {
    throw new AppError(401, 'REFRESH_INVALID', 'Session is invalid');
  }

  // Reuse detection: if an already-revoked refresh token is presented, revoke all sessions for that user
  if (session.revokedAt) {
    await SessionModel.updateMany(
      { userId: session.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw new AppError(401, 'REFRESH_REUSED', 'Session was revoked for security. Please sign in again.');
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    throw new AppError(401, 'REFRESH_EXPIRED', 'Session expired. Please sign in again.');
  }

  const user = await UserModel.findById(session.userId);
  if (!user || user.status !== 'active') {
    session.revokedAt = new Date();
    await session.save();
    throw new AppError(401, 'UNAUTHORIZED', 'Account is not active');
  }

  // Rotate token
  session.revokedAt = new Date();
  await session.save();

  return issueSessionForUser(user, userAgent);
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = sha256Hex(rawRefreshToken);
  await SessionModel.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}
