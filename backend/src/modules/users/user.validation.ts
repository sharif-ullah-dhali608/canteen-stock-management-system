import { z } from 'zod';
import { USER_ROLES } from '../../types/api.types';

export const createUserSchema = z.object({
  fullName: z.string().min(2).max(100).trim(),
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(128),
  role: z.enum(USER_ROLES as [string, ...string[]]),
  status: z.enum(['active', 'inactive']).optional(),
  profileImage: z.string().max(2_000_000).optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().min(2).max(100).trim().optional(),
  email: z.string().email().toLowerCase().trim().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'inactive']),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(USER_ROLES as [string, ...string[]]),
});
