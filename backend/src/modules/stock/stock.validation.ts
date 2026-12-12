import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const stockInSchema = z.object({
  productId: objectIdString,
  unitId: objectIdString.optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitPrice: z.coerce.number().min(0).optional(),
  reason: z.string().min(1).max(200).trim(),
  reference: z.string().max(100).trim().optional().default(''),
  notes: z.string().max(500).trim().optional().default(''),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  idempotencyKey: z.string().max(100).trim().optional(),
});

export const stockOutSchema = z.object({
  productId: objectIdString,
  unitId: objectIdString.optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  reason: z.string().min(1).max(200).trim(),
  movementType: z.enum(['stock_out', 'damaged_out', 'expired_out']).optional(),
  reference: z.string().max(100).trim().optional().default(''),
  notes: z.string().max(500).trim().optional().default(''),
  imageUrl: z.string().max(500).optional().default(''),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  idempotencyKey: z.string().max(100).trim().optional(),
});
