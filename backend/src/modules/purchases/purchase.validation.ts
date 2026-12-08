import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const purchaseItemSchema = z.object({
  productId: objectIdString,
  unitId: objectIdString.optional(),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative'),
});

export const createPurchaseSchema = z.object({
  supplierId: objectIdString,
  items: z.array(purchaseItemSchema).min(1, 'At least one item is required'),
  discount: z.coerce.number().min(0).default(0),
  additionalCost: z.coerce.number().min(0).default(0),
  notes: z.string().max(1000).trim().optional().default(''),
});

export const updatePurchaseSchema = createPurchaseSchema.partial();
