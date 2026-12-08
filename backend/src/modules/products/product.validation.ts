import { z } from 'zod';

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

export const createProductSchema = z.object({
  sku: z.string().min(1).max(50).trim().toUpperCase(),
  name: z.string().min(1).max(150).trim(),
  description: z.string().max(1000).trim().optional().default(''),
  categoryId: objectIdString,
  unitId: objectIdString,
  additionalUnitIds: z.array(objectIdString).refine((ids) => new Set(ids).size === ids.length, {
    message: 'Additional units must be unique',
  }).optional().default([]),
  additionalOpeningStock: z.array(z.object({
    unitId: objectIdString,
    quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  })).refine((entries) => new Set(entries.map((entry) => entry.unitId)).size === entries.length, {
    message: 'Opening stock units must be unique',
  }).optional().default([]),
  purchasePrice: z.coerce.number().min(0),
  minimumStock: z.coerce.number().min(0).default(0),
  reorderQuantity: z.coerce.number().min(0).default(0),
  imageUrl: z.string().max(500).optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
  openingStock: z.coerce.number().min(0).optional().default(0),
});

export const updateProductSchema = z.object({
  sku: z.string().min(1).max(50).trim().toUpperCase().optional(),
  name: z.string().min(1).max(150).trim().optional(),
  description: z.string().max(1000).trim().optional(),
  categoryId: objectIdString.optional(),
  unitId: objectIdString.optional(),
  additionalUnitIds: z.array(objectIdString).refine((ids) => new Set(ids).size === ids.length, {
    message: 'Additional units must be unique',
  }).optional(),
  purchasePrice: z.coerce.number().min(0).optional(),
  minimumStock: z.coerce.number().min(0).optional(),
  reorderQuantity: z.coerce.number().min(0).optional(),
  imageUrl: z.string().max(500).optional(),
  status: z.enum(['active', 'inactive', 'archived']).optional(),
});
