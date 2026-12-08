import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { IUser, UserModel } from '../users/user.model';
import { sendPasswordResetEmail } from './passwordResetEmail';
import { RefreshTokenModel } from './refreshToken.model';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user: IUser): string {
  const options: SignOptions = { expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, role: user.role },
    env.JWT_ACCESS_SECRET,
    options,
  );
}

function signRefreshToken(user: IUser): string {
  const options: SignOptions = { expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'] };
  return jwt.sign(
    { sub: user._id.toString(), jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    options,
  );
}

function getRefreshExpiryDate(): Date {
  // Default 7 days
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  password: string;
}) {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw new AppError(409, 'Email is already registered', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  // Registration is restricted to the lowest-privilege 'cashier' role.
  const user = await UserModel.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    role: 'cashier',
    status: 'active',
  });

  return user.toJSON();
}

export async function loginUser(
  input: { email: string; password: string },
  requestReference?: string,
) {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'active') {
    throw new AppError(403, 'Account is inactive. Contact administrator.', 'ACCOUNT_INACTIVE');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: getRefreshExpiryDate(),
  });

  await recordAuditLog({
    userId: user._id,
    action: 'USER_LOGIN',
    entityType: 'user',
    entityId: user._id,
    newData: { email: user.email, role: user.role },
    requestReference,
  });

  return {
    accessToken,
    refreshToken,
    user: user.toJSON(),
  };
}

export async function refreshAccessToken(rawRefreshToken: string) {
  let decoded: { sub: string };
  try {
    decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as { sub: string };
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshTokenModel.findOne({ tokenHash });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AppError(401, 'Refresh token is revoked or expired', 'INVALID_REFRESH_TOKEN');
  }

  const user = await UserModel.findById(decoded.sub);
  if (!user || user.status !== 'active') {
    throw new AppError(401, 'User not found or inactive', 'UNAUTHORIZED');
  }

  // Rotate refresh token
  stored.revokedAt = new Date();
  await stored.save();

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(newRefreshToken),
    expiresAt: getRefreshExpiryDate(),
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: user.toJSON(),
  };
}

export async function logoutUser(rawRefreshToken?: string) {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await RefreshTokenModel.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function requestPasswordReset(email: string) {
  const emailConfigured = Boolean(env.RESEND_API_KEY && env.PASSWORD_RESET_FROM_EMAIL);
  if (env.NODE_ENV === 'production' && !emailConfigured) {
    throw new AppError(
      503,
      'Password reset email is not configured. Contact the administrator.',
      'EMAIL_NOT_CONFIGURED',
    );
  }

  const user = await UserModel.findOne({ email });
  if (!user) {
    // Do not leak user existence
    return { message: 'If the email exists, password reset instructions have been generated.' };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetTokenHash = hashToken(rawToken);
  user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  if (emailConfigured) {
    const frontendOrigin = env.FRONTEND_URL.split(',')[0].trim().replace(/\/+$/, '');
    const resetUrl = `${frontendOrigin}/reset-password?token=${encodeURIComponent(rawToken)}`;
    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch (error) {
      user.resetTokenHash = null;
      user.resetTokenExpiresAt = null;
      await user.save();
      throw error;
    }
  }

  return {
    message: 'If the email exists, password reset instructions have been generated.',
    ...(!emailConfigured && env.NODE_ENV !== 'production' ? { resetToken: rawToken } : {}),
  };
}

export async function resetPassword(token: string, newPassword: string) {
  const tokenHash = hashToken(token);
  const user = await UserModel.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpiresAt');

  if (!user) {
    throw new AppError(400, 'Invalid or expired reset token', 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();

  // Revoke all existing refresh tokens for this user
  await RefreshTokenModel.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function getCurrentUser(userId: string) {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND');
  }
  return user.toJSON();
}

export async function updateProfileImage(
  userId: string,
  profileImage: string,
  requestReference?: string,
) {
  const user = await UserModel.findById(userId);
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const hadProfileImage = Boolean(user.profileImage);
  user.profileImage = profileImage;
  await user.save();

  await recordAuditLog({
    userId: user._id,
    action: profileImage ? 'PROFILE_IMAGE_UPDATED' : 'PROFILE_IMAGE_REMOVED',
    entityType: 'user',
    entityId: user._id,
    oldData: { hasProfileImage: hadProfileImage },
    newData: { hasProfileImage: Boolean(profileImage) },
    requestReference,
  });

  return user.toJSON();
}
