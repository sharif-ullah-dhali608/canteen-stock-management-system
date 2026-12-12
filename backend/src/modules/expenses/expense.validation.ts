import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createExpenseCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).trim().optional().default(''),
});

export const updateExpenseCategorySchema = createExpenseCategorySchema.partial().extend({
  status: z.enum(['active', 'archived']).optional(),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1).max(150),
  categoryId: objectIdString,
  amount: z.coerce.number().finite().positive().max(1_000_000_000),
  referenceNo: z.string().max(60).trim().optional(),
  note: z.string().max(1000).trim().optional().default(''),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
