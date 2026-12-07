import { z } from 'zod';
import type { Requirement } from '@/services/order/interface';
import {
  quantity,
  validLotQuantity,
} from '@/features/resources/components/quantitySchema';

export const startStepSchema = z.object({
  station_code: z.string().min(1, 'Select an available station'),
});
const lotConsumption = (materials: Requirement[]) =>
  z
    .object({
      resource_code: z.string().min(1),
      lot_number: z.string().max(64),
      actual_quantity: quantity,
    })
    .refine((row) => row.actual_quantity === 0 || !!row.lot_number, {
      path: ['lot_number'],
      message: 'Select a material lot',
    })
    .refine(
      (row) =>
        validLotQuantity(
          materials.find((item) => item.resource_code === row.resource_code)
            ?.unit,
          row.actual_quantity
        ),
      {
        path: ['actual_quantity'],
        message: 'Enter a whole number of units',
      }
    )
    .transform((row) => ({ ...row, lot_number: row.lot_number || undefined }));

export const completeStepSchema = (materials: Requirement[]) =>
  z.object({
    consumptions: z.array(lotConsumption(materials)),
  });

export const dispatchSchema = (materials: Requirement[]) =>
  completeStepSchema(materials).refine(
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

export const reworkOrderSchema = (
  currentStep: number,
  materials: Requirement[]
) =>
  z
    .object({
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
      stock_unused: z.boolean(),
      consumptions: z.array(lotConsumption(materials)),
    })
    .refine(
      ({ consumptions, stock_unused }) =>
        !materials.length ||
        stock_unused ||
        consumptions.some((row) => row.actual_quantity > 0),
      {
        path: ['stock_unused'],
        message:
          'Enter the quantity used or scrapped, or confirm that no material was used.',
      }
    )
    .transform(({ target_step_sequence, rework_note, consumptions }) => ({
      target_step_sequence,
      rework_note,
      consumptions: consumptions.filter((row) => row.actual_quantity > 0),
    }));
