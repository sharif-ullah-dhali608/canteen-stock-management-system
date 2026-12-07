import { z } from 'zod';

export const createSupplierSchema = z.object({
  name: z.string().min(1).max(150).trim(),
  contactPerson: z.string().max(100).trim().optional().default(''),
  phone: z.string().max(30).trim().optional().default(''),
  email: z.string().email().toLowerCase().trim().or(z.literal('')).optional().default(''),
  address: z.string().max(300).trim().optional().default(''),
  notes: z.string().max(500).trim().optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const updateSupplierSchema = createSupplierSchema.partial();
