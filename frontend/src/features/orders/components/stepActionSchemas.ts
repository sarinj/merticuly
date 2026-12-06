import { z } from 'zod';
import { resourceCodes } from '@/services/resource/interface';
import {
  quantity,
  validLotQuantity,
} from '@/features/resources/components/quantitySchema';

export const startStepSchema = z.object({
  station_code: z.string().min(1, 'Select an available station'),
});
const lotConsumption = z
  .object({
    resource_code: z.enum(resourceCodes),
    lot_number: z.string().min(1, 'Select a material lot').max(64),
    actual_quantity: quantity,
  })
  .refine((row) => validLotQuantity(row.resource_code, row.actual_quantity), {
    path: ['actual_quantity'],
    message: 'Enter a whole number of units',
  });

export const completeStepSchema = z.object({
  consumptions: z.array(lotConsumption),
});

export const dispatchSchema = completeStepSchema.refine(
  ({ consumptions }) =>
    consumptions.some(
      (row) => row.resource_code === 'UDI_KIT' && row.actual_quantity >= 1
    ),
  {
    path: ['consumptions', 'root'],
    message: 'Dispatch requires at least one whole UDI kit.',
  }
);

export const holdOrderSchema = z.object({
  hold_reason: z
    .string()
    .trim()
    .min(5, 'Specify dimensional or QA hold reason')
    .max(240),
});
export const returnToQueueSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason for returning this step.')
    .max(240),
  work_not_started: z.boolean().pipe(
    z.literal(true, {
      error: 'Confirm that work on this step has not begun.',
    })
  ),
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
