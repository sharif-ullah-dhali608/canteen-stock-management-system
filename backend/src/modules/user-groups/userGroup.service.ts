import { AppError } from '../../utils/AppError';
import { recordAuditLog } from '../audit-logs/auditLog.service';
import { UserModel } from '../users/user.model';
import { UserGroupModel } from './userGroup.model';

const DEFAULT_GROUPS = [
  {
    name: 'Admin',
    slug: 'admin',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'product.view',
      'product.create',
      'product.update',
      'product.delete',
      'category.view',
      'category.manage',
      'unit.view',
      'unit.manage',
      'supplier.view',
      'supplier.manage',
      'purchase.view',
      'purchase.create',
      'purchase.receive',
      'stock.view',
      'stock.in',
      'stock.out',
      'adjustment.view',
      'adjustment.create',
      'adjustment.approve',
      'stock_count.view',
      'stock_count.create',
      'stock_count.approve',
      'expense.view',
      'expense.manage',
      'cash_balance.view',
      'cash_balance.manage',
      'report.view',
      'user.view',
      'user.manage',
      'audit.view',
    ],
  },
  {
    name: 'Manager',
    slug: 'manager',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'product.view',
      'category.view',
      'unit.view',
      'supplier.view',
      'supplier.manage',
      'purchase.view',
      'purchase.create',
      'purchase.receive',
      'stock.view',
      'adjustment.view',
      'adjustment.approve',
      'stock_count.view',
      'stock_count.approve',
      'expense.view',
      'expense.manage',
      'cash_balance.view',
      'cash_balance.manage',
      'report.view',
    ],
  },
  {
    name: 'Stock Manager',
    slug: 'stock_manager',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'product.view',
      'stock.view',
      'stock.in',
      'stock.out',
      'adjustment.view',
      'adjustment.create',
      'stock_count.view',
      'stock_count.create',
    ],
  },
  {
    name: 'Cashier',
    slug: 'cashier',
    isSystem: true,
    permissions: ['dashboard.view', 'product.view', 'stock.view'],
  },
];

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

async function ensureDefaultGroups() {
  const count = await UserGroupModel.countDocuments();
  if (count === 0) {
    await UserGroupModel.insertMany(DEFAULT_GROUPS);
  }
}

export async function listUserGroups(search?: string) {
  await ensureDefaultGroups();
  const filter: Record<string, unknown> = {};
  if (search && search.trim()) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [{ name: regex }, { slug: regex }];
  }

  const [groups, roleCounts] = await Promise.all([
    UserGroupModel.find(filter).sort({ isSystem: -1, createdAt: 1 }).lean(),
    UserModel.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(roleCounts.map((r) => [r._id, r.count]));
  return groups.map((g) => ({
    ...g,
    totalUsers: countMap.get(g.slug) ?? 0,
  }));
}

export async function createUserGroup(
  name: string,
  actorId: string,
  requestReference?: string,
) {
  const slug = toSlug(name);
  if (!slug) {
    throw new AppError(400, 'Group name must contain alphanumeric characters', 'INVALID_NAME');
  }

  const existing = await UserGroupModel.findOne({ $or: [{ name }, { slug }] }).lean();
  if (existing) {
    throw new AppError(409, 'A user group with this name already exists', 'GROUP_EXISTS');
  }

  const created = await UserGroupModel.create({
    name: name.trim(),
    slug,
    permissions: ['dashboard.view'],
    isSystem: false,
  });

  await recordAuditLog({
    userId: actorId,
    action: 'USER_GROUP_CREATED',
    entityType: 'userGroup',
    entityId: created._id,
    newData: { name: created.name, slug: created.slug },
    requestReference,
  });

  return { ...created.toObject(), totalUsers: 0 };
}

export async function updateGroupPermissions(
  id: string,
  permissions: string[],
  actorId: string,
  requestReference?: string,
) {
  const group = await UserGroupModel.findById(id);
  if (!group) {
    throw new AppError(404, 'User group not found', 'NOT_FOUND');
  }

  const oldPermissions = [...group.permissions];
  group.permissions = Array.from(new Set(permissions));
  await group.save();

  await recordAuditLog({
    userId: actorId,
    action: 'USER_GROUP_PERMISSIONS_UPDATED',
    entityType: 'userGroup',
    entityId: group._id,
    oldData: { permissions: oldPermissions },
    newData: { permissions: group.permissions },
    requestReference,
  });

  return group.toObject();
}

export async function copyGroupPermissions(
  targetId: string,
  sourceGroupId: string,
  actorId: string,
  requestReference?: string,
) {
  const [target, source] = await Promise.all([
    UserGroupModel.findById(targetId),
    UserGroupModel.findById(sourceGroupId).lean(),
  ]);

  if (!target) throw new AppError(404, 'Target user group not found', 'NOT_FOUND');
  if (!source) throw new AppError(404, 'Source user group not found', 'NOT_FOUND');

  const oldPermissions = [...target.permissions];
  target.permissions = [...source.permissions];
  await target.save();

  await recordAuditLog({
    userId: actorId,
    action: 'USER_GROUP_PERMISSIONS_COPIED',
    entityType: 'userGroup',
    entityId: target._id,
    oldData: { permissions: oldPermissions },
    newData: { copiedFrom: source.name, permissions: target.permissions },
    requestReference,
  });

  return target.toObject();
}

export async function deleteUserGroup(
  id: string,
  actorId: string,
  requestReference?: string,
) {
  const group = await UserGroupModel.findById(id);
  if (!group) throw new AppError(404, 'User group not found', 'NOT_FOUND');
  if (group.isSystem) {
    throw new AppError(400, 'System default groups cannot be deleted', 'SYSTEM_GROUP_LOCKED');
  }

  await group.deleteOne();

  await recordAuditLog({
    userId: actorId,
    action: 'USER_GROUP_DELETED',
    entityType: 'userGroup',
    entityId: group._id,
    oldData: { name: group.name, slug: group.slug },
    requestReference,
  });

  return { id };
}
