import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createStockCountSchema = z.object({
  notes: z.string().max(500).trim().optional().default(''),
  productIds: z.array(objectIdString).optional(),
});

export const upsertStockCountItemsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: objectIdString,
        physicalQuantity: z.coerce.number().min(0, 'Physical quantity cannot be negative'),
        notes: z.string().max(300).trim().optional().default(''),
      }),
    )
    .min(1),
});

export const reviewStockCountSchema = z.object({
  reviewNotes: z.string().max(500).trim().optional().default(''),
});
