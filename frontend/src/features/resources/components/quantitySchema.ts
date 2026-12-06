import { z } from 'zod';
import type { ResourceCode } from '@/services/resource/interface';

export function validLotQuantity(code: ResourceCode, value: number) {
  return (
    (code !== 'UDI_KIT' && code !== 'STERILE_PACK') || Number.isInteger(value)
  );
}

export const quantity = z
  .union([z.number(), z.string().trim().min(1, 'Enter a quantity')])
  .pipe(
    z.coerce
      .number<string | number>()
      .min(0)
      .max(99999999.99)
      .refine(
        (value) => /^\d+(\.\d{1,2})?$/.test(String(value)),
        'Use up to two decimal places'
      )
  );
