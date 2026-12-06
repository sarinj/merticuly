import { z } from 'zod';

export const createOrderSchema = z.object({
  case_reference: z
    .string()
    .regex(
      /^CASE-TH-\d{4}$/,
      'Use CASE-TH- followed by four digits, for example CASE-TH-4092'
    ),
  hospital_code: z.string().trim().min(3).max(24),
  implant_category: z.enum([
    'CRANIAL_TI',
    'MANDIBULAR_TI',
    'ORBITAL_TI',
    'CRANIAL_PEEK',
  ]),
  target_delivery_date: z
    .string()
    .min(1, 'Target surgical date is required')
    .pipe(z.iso.date()),
  priority: z.enum(['URGENT', 'STANDARD']),
});
