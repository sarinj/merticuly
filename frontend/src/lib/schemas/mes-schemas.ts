import { z } from 'zod';
import { resourceCodes } from '@/services/resource/interface';

const quantity = z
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

export const createOrderSchema = z.object({
  case_reference: z
    .string()
    .regex(
      /^CASE-TH-\d{4}$/,
      'Must match PDPA/HIPAA anonymized format CASE-TH-XXXX'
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
export const startStepSchema = z.object({
  station_code: z.string().min(1, 'Select an available station'),
});
export const completeStepSchema = z.object({
  consumptions: z.array(
    z.object({
      resource_code: z.enum(resourceCodes),
      lot_number: z.string().min(1, 'Select a material lot').max(64),
      actual_quantity: quantity,
    })
  ),
});
export const holdOrderSchema = z.object({
  hold_reason: z
    .string()
    .trim()
    .min(5, 'Specify dimensional or QA hold reason')
    .max(240),
});
export const reworkOrderSchema = (currentStep: number) =>
  z.object({
    target_step_sequence: z.coerce
      .number<string | number>()
      .int()
      .min(1, 'Select an earlier step')
      .max(currentStep - 1, 'Select an earlier step'),
    rework_note: z
      .string()
      .trim()
      .min(5, 'Provide rework instruction')
      .max(500),
  });
export const replenishResourceSchema = z.object({
  resource_code: z.enum(resourceCodes, { error: 'Select a resource' }),
  quantity_added: quantity.refine(
    (value) => value > 0,
    'Quantity must be greater than 0'
  ),
  lot_number: z.string().trim().min(4, 'Batch / Lot # is required').max(64),
  receiving_note: z.string().trim().max(500).optional(),
});

export const adjustmentReasons = ['CYCLE_COUNT', 'SCRAP', 'OTHER'] as const;

export const adjustStockSchema = z.object({
  resource_code: z.enum(resourceCodes, { error: 'Select a resource' }),
  lot_number: z.string().min(1, 'Select an active lot').max(64),
  expected_unreserved: quantity,
  new_unreserved: quantity,
  reason: z.enum(adjustmentReasons),
  note: z.string().trim().max(500).optional(),
});
