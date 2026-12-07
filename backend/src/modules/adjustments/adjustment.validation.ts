import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createAdjustmentSchema = z.object({
  productId: objectIdString,
  requestedQuantity: z.coerce.number().min(0, 'Requested quantity cannot be negative'),
  reason: z.string().min(1).max(200).trim(),
  notes: z.string().max(500).trim().optional().default(''),
});

export const reviewAdjustmentSchema = z.object({
  reviewNotes: z.string().max(500).trim().optional().default(''),
});
