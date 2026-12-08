import bcrypt from 'bcrypt';
import { UserRole } from '../../types/api.types';
import { AppError } from '../../utils/AppError';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { RefreshTokenModel } from '../auth/refreshToken.model';
import { UserModel } from './user.model';

export async function listUsers(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const filter: Record<string, unknown> = {};

  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;
  if (query.search && typeof query.search === 'string') {
    const regex = new RegExp(query.search.trim(), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }

  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return { users, pagination: buildPaginationMeta(page, limit, total) };
}

export async function createUser(
  input: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    status?: 'active' | 'inactive';
    profileImage?: string;
  },
  actorId: string,
  requestReference?: string,
) {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw new AppError(409, 'Email already in use', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await UserModel.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    role: input.role,
    status: input.status ?? 'active',
    profileImage: input.profileImage ?? '',
  });

  await recordAuditLog({
    userId: actorId,
    action: 'USER_CREATED',
    entityType: 'user',
    entityId: user._id,
    newData: { email: user.email, role: user.role, status: user.status },
    requestReference,
  });

  return user.toJSON();
}

export async function getUserById(id: string) {
  const user = await UserModel.findById(id).lean();
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');
  return user;
}

export async function updateUser(
  id: string,
  input: { fullName?: string; email?: string; password?: string },
  actorId: string,
  requestReference?: string,
) {
  const user = await UserModel.findById(id);
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const oldData = { fullName: user.fullName, email: user.email };

  if (input.email && input.email !== user.email) {
    const dup = await UserModel.findOne({ email: input.email, _id: { $ne: id } }).lean();
    if (dup) throw new AppError(409, 'Email already in use', 'EMAIL_EXISTS');
    user.email = input.email;
  }
  if (input.fullName) user.fullName = input.fullName;
  if (input.password) {
    user.passwordHash = await bcrypt.hash(input.password, 12);
  }

  await user.save();

  await recordAuditLog({
    userId: actorId,
    action: 'USER_UPDATED',
    entityType: 'user',
    entityId: user._id,
    oldData,
    newData: { fullName: user.fullName, email: user.email },
    requestReference,
  });

  return user.toJSON();
}

export async function updateUserStatus(
  id: string,
  status: 'active' | 'inactive',
  actorId: string,
  requestReference?: string,
) {
  if (id === actorId && status === 'inactive') {
    throw new AppError(400, 'Cannot deactivate your own account', 'SELF_DEACTIVATION');
  }

  const user = await UserModel.findById(id);
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const oldStatus = user.status;
  user.status = status;
  await user.save();

  if (status === 'inactive') {
    await RefreshTokenModel.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  await recordAuditLog({
    userId: actorId,
    action: 'USER_STATUS_CHANGED',
    entityType: 'user',
    entityId: user._id,
    oldData: { status: oldStatus },
    newData: { status },
    requestReference,
  });

  return user.toJSON();
}

export async function updateUserRole(
  id: string,
  role: UserRole,
  actorId: string,
  requestReference?: string,
) {
  const user = await UserModel.findById(id);
  if (!user) throw new AppError(404, 'User not found', 'NOT_FOUND');

  const oldRole = user.role;
  user.role = role;
  await user.save();

  await recordAuditLog({
    userId: actorId,
    action: 'USER_ROLE_CHANGED',
    entityType: 'user',
    entityId: user._id,
    oldData: { role: oldRole },
    newData: { role },
    requestReference,
  });

  return user.toJSON();
}
