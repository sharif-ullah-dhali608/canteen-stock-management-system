import { z } from 'zod';

export const createUserGroupSchema = z.object({
  name: z.string().trim().min(2).max(60),
});

export const updateGroupPermissionsSchema = z.object({
  permissions: z.array(z.string().trim().min(1)).default([]),
});

export const copyGroupPermissionsSchema = z.object({
  sourceGroupId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid source group ID'),
});
