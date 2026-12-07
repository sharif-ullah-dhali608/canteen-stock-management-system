import { z } from 'zod';

export const createUnitSchema = z.object({
  name: z.string().min(1).max(60).trim(),
  symbol: z.string().min(1).max(20).trim(),
});

export const updateUnitSchema = z.object({
  name: z.string().min(1).max(60).trim().optional(),
  symbol: z.string().min(1).max(20).trim().optional(),
  status: z.enum(['active', 'archived']).optional(),
});
