import { z } from 'zod';
import { resourceCodes } from '@/services/resource/interface';
import { quantity, validLotQuantity } from './quantitySchema';

export const adjustmentReasons = ['CYCLE_COUNT', 'SCRAP', 'OTHER'] as const;

export const adjustStockSchema = z
  .object({
    resource_code: z.enum(resourceCodes, { error: 'Select a resource' }),
    lot_number: z.string().min(1, 'Select an active lot').max(64),
    expected_unreserved: quantity,
    new_unreserved: quantity,
    reason: z.enum(adjustmentReasons),
    note: z.string().trim().max(500).optional(),
  })
  .refine((row) => validLotQuantity(row.resource_code, row.new_unreserved), {
    path: ['new_unreserved'],
    message: 'Enter a whole number of units',
  });
