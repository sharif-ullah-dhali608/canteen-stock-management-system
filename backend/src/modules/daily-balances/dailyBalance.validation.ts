import { z } from 'zod';

export const createDailyBalanceSchema = z.object({
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  openingBalance: z.coerce.number().finite().min(0).max(1_000_000_000).optional().default(0),
  totalSell: z.coerce.number().finite().min(0).max(1_000_000_000).optional().default(0),
  closingBalance: z.coerce.number().finite().min(0).max(2_000_000_000).optional(),
  cashTaken: z.coerce.number().finite().min(0).max(2_000_000_000).optional().default(0),
  takenBy: z.string().max(200).trim().optional().default(''),
  takenReason: z.string().max(500).trim().optional().default(''),
  notes: z.string().max(1000).trim().optional().default(''),
  status: z.enum(['open', 'closed']).optional().default('open'),
});

export const updateDailyBalanceSchema = z.object({
  openingBalance: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
  totalSell: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
  closingBalance: z.coerce.number().finite().min(0).max(2_000_000_000).optional(),
  cashTaken: z.coerce.number().finite().min(0).max(2_000_000_000).optional(),
  takenBy: z.string().max(200).trim().optional(),
  takenReason: z.string().max(500).trim().optional(),
  notes: z.string().max(1000).trim().optional(),
  status: z.enum(['open', 'closed']).optional(),
});