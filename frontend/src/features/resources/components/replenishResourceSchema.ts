import { z } from 'zod';
import { resourceCodes } from '@/services/resource/interface';
import { quantity, validLotQuantity } from './quantitySchema';

export const replenishResourceSchema = z
  .object({
    resource_code: z.enum(resourceCodes, { error: 'Select a resource' }),
    quantity_added: quantity.refine(
      (value) => value > 0,
      'Quantity must be greater than 0'
    ),
    lot_number: z.string().trim().min(4, 'Batch / Lot # is required').max(64),
    receiving_note: z.string().trim().max(500).optional(),
  })
  .refine((row) => validLotQuantity(row.resource_code, row.quantity_added), {
    path: ['quantity_added'],
    message: 'Enter a whole number of units',
  });
