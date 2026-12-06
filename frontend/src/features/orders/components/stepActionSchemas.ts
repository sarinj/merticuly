import { z } from 'zod';
import { resourceCodes } from '@/services/resource/interface';
import { quantity } from '@/features/resources/components/quantitySchema';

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
