import { useId, useRef } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import type { OrderDetail } from '@/services/order/interface';
import type { Resolution } from '@/services/order/orderApi';
import { useResolveHoldMutation } from '@/services/order/query/orderMutation';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { reworkOrderSchema } from './stepActionSchemas';

interface HoldSignoffFormProps {
  action: Resolution['action'];
  order: OrderDetail;
  executionId: number;
  holdId: number;
  cancel: () => void;
}

export function HoldSignoffForm({
  action,
  order,
  executionId,
  holdId,
  cancel,
}: HoldSignoffFormProps) {
  const rework = action === 'REWORK';
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const mutation = useResolveHoldMutation(order.order_code, () => ({
    username: username.current?.value.trim() ?? '',
    password: password.current?.value ?? '',
  }));
  const requirements = order.current_execution?.requirements ?? [];
  const schema = reworkOrderSchema(
    order.current_step.sequence_number,
    requirements
  );
  const unusedErrorId = useId();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: rework ? zodResolver(schema) : undefined,
    defaultValues: {
      target_step_sequence: '',
      stock_unused: false,
      consumptions: requirements.flatMap((material) =>
        (material.lot_options ?? []).map((lot) => ({
          resource_code: material.resource_code,
          lot_number: lot.lot_number,
          actual_quantity: 0,
        }))
      ),
    },
  });

  const { fields: lots } = useFieldArray({ control, name: 'consumptions' });
  const stockUnused = useWatch({ control, name: 'stock_unused' });
  const recorded = useWatch({ control, name: 'consumptions' });
  const hasUsage = recorded.some((lot) => Number(lot.actual_quantity) > 0);

  return (
    <form
      className="grid gap-3.5 p-3 rounded-md border border-[#fcd34d] bg-[#fffbeb]"
      onSubmit={handleSubmit((values) =>
        mutation.mutate(
          rework
            ? {
                ...values,
                action: 'REWORK',
                execution_id: executionId,
                hold_id: holdId,
              }
            : { action: 'RESUME', execution_id: executionId, hold_id: holdId }
        )
      )}
    >
      {rework && (
        <>
          <Field
            label="Return to Step"
            error={errors.target_step_sequence?.message}
          >
            <Controller
              control={control}
              name="target_step_sequence"
              render={({ field, fieldState }) => (
                <SelectControl
                  aria-label="Return to Step"
                  aria-invalid={fieldState.invalid}
                  placeholder="Select an earlier step"
                  options={order.progress
                    .filter(
                      (step) =>
                        step.sequence_number <
                        order.current_step.sequence_number
                    )
                    .map((step) => ({
                      value: String(step.sequence_number),
                      label: `${step.sequence_number}. ${step.name}`,
                    }))}
                  value={String(field.value)}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
          <Field label="Rework Instruction" error={errors.rework_note?.message}>
            <Textarea rows={2} {...register('rework_note')} />
          </Field>
          {requirements.length > 0 && (
            <fieldset className="grid min-w-0 gap-2">
              <legend className="font-semibold">
                Material used or scrapped
              </legend>
              <p className="text-xs text-muted">
                Record stock used on this attempt. Signing deducts these
                quantities and releases the remaining reservation.
              </p>
              {lots.map((row, index) => {
                const material = requirements.find(
                  (item) => item.resource_code === row.resource_code
                )!;
                const lot = material.lot_options?.find(
                  (item) => item.lot_number === row.lot_number
                );
                return (
                  <Field
                    key={row.id}
                    label={`${material.name} · ${row.lot_number} (${material.unit})`}
                    hint={`${amount(lot?.deductible_quantity ?? 0, material.unit)} usable`}
                    error={
                      errors.consumptions?.[index]?.actual_quantity?.message
                    }
                  >
                    <Input
                      type="number"
                      min="0"
                      max={Number(lot?.deductible_quantity ?? 0)}
                      step={material.unit === 'units' ? 1 : 0.01}
                      readOnly={stockUnused}
                      {...register(`consumptions.${index}.actual_quantity`, {
                        setValueAs: (value: string | number) =>
                          value === '' ? 0 : value,
                      })}
                    />
                  </Field>
                );
              })}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  disabled={hasUsage}
                  aria-invalid={!!errors.stock_unused}
                  aria-describedby={
                    errors.stock_unused ? unusedErrorId : undefined
                  }
                  {...register('stock_unused')}
                />
                No material was used or scrapped on this attempt.
              </label>
              {errors.stock_unused && (
                <p
                  id={unusedErrorId}
                  role="alert"
                  className="text-xs text-danger"
                >
                  {errors.stock_unused.message}
                </p>
              )}
            </fieldset>
          )}
        </>
      )}
      <Field label="QA username">
        <Input
          ref={username}
          required
          autoComplete="username"
          name="username"
        />
      </Field>
      <Field label="QA password">
        <Input
          ref={password}
          required
          type="password"
          autoComplete="current-password"
          name="password"
        />
      </Field>
      <FormError error={mutation.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={mutation.isPending}
          onClick={cancel}
        >
          Cancel
        </Button>
        <Button variant="warning" type="submit" disabled={mutation.isPending}>
          {rework ? 'Sign & Confirm Rework' : 'Sign & Resume'}
        </Button>
      </div>
    </form>
  );
}
