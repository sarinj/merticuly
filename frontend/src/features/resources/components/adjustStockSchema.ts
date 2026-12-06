import { z } from 'zod';
import type { Pool } from '@/services/resource/interface';
import { quantity, validLotQuantity } from './quantitySchema';

export const adjustmentReasons = ['CYCLE_COUNT', 'SCRAP', 'OTHER'] as const;

export const adjustStockSchema = (pools: Pick<Pool, 'unit' | 'code'>[]) =>
  z
    .object({
      resource_code: z.string().min(1, 'Select a resource'),
      lot_number: z.string().min(1, 'Select an active lot').max(64),
      expected_unreserved: quantity,
      new_unreserved: quantity,
      reason: z.enum(adjustmentReasons),
      note: z.string().trim().max(500).optional(),
    })
    .refine(
      (row) =>
        validLotQuantity(
          pools.find((pool) => pool.code === row.resource_code)?.unit,
          row.new_unreserved
        ),
      {
        path: ['new_unreserved'],
        message: 'Enter a whole number of units',
      }
    );
