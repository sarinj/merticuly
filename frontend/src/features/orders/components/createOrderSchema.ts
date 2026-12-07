import { z } from 'zod';

export const createOrderSchema = z.object({
  case_reference: z.string().trim().min(1, 'Enter a synthetic case reference.'),
  hospital_code: z.string().trim().min(1, 'Enter a surgeon or hospital code.'),
  implant_category: z.string().min(1, 'Select an active implant piece').max(20),
  target_delivery_date: z
    .string()
    .min(1, 'Target surgical date is required')
    .pipe(z.iso.date()),
  priority: z.enum(['URGENT', 'STANDARD']),
});
