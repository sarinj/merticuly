import { useRef, useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CirclePause, Plus, Undo2, X } from 'lucide-react';
import type { z } from 'zod';
import { materialShortName } from '@/services/resource/interface';
import type { Execution, OrderDetail } from '@/services/order/interface';
import {
  useCompleteStepMutation,
  useHoldOrderMutation,
} from '@/services/order/query/orderMutation';
import {
  completeStepSchema,
  dispatchSchema,
  holdOrderSchema,
} from './stepActionSchemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';
import { cn } from '@/lib/utils';
import { ReturnToQueueForm } from './ReturnToQueueForm';

interface HoldFormProps {
  code: string;
  executionId: number;
  cancel: () => void;
}

function HoldForm({ code, executionId, cancel }: HoldFormProps) {
  const mutation = useHoldOrderMutation(code);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof holdOrderSchema>>({
    resolver: zodResolver(holdOrderSchema),
  });
  return (
    <form
      className="grid gap-3.5 p-3 rounded-md border border-[#fcd34d] bg-[#fffbeb]"
      onSubmit={handleSubmit((values) =>
        mutation.mutate({ ...values, execution_id: executionId })
      )}
    >
      <Field label="Hold Reason" error={errors.hold_reason?.message}>
        <Textarea
          rows={2}
          placeholder="CMM +0.04mm variance"
          {...register('hold_reason')}
        />
      </Field>
      <FormError error={mutation.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          onClick={cancel}
          disabled={mutation.isPending}
        >
          Cancel
        </Button>
        <Button variant="warning" type="submit" disabled={mutation.isPending}>
          Confirm Quality Hold
        </Button>
      </div>
    </form>
  );
}

interface CompleteStepProps {
  order: OrderDetail;
  execution: Execution;
}

export function CompleteStep({ order, execution }: CompleteStepProps) {
  const [action, setAction] = useState<'hold' | 'return' | null>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const requirements = execution.requirements ?? [];
  const sequence = order.current_step.sequence_number;
  const final = sequence === 5;
  const schema = final
    ? dispatchSchema(requirements)
    : completeStepSchema(requirements);
  const mutation = useCompleteStepMutation(order.order_code);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      consumptions: requirements.flatMap((row) => {
        const reserved = Object.entries(row.reserved_lots);
        if (reserved.length)
          return reserved.map(([lot, value]) => ({
            resource_code: row.resource_code,
            lot_number: lot,
            actual_quantity: Number(value),
          }));
        let remaining = Number(row.baseline_quantity);
        const allocations = [];
        for (const lot of row.lot_options ?? []) {
          if (!remaining) break;
          const quantity = Math.min(remaining, Number(lot.deductible_quantity));
          allocations.push({
            resource_code: row.resource_code,
            lot_number: lot.lot_number,
            actual_quantity: quantity,
          });
          remaining = Math.round((remaining - quantity) * 100) / 100;
        }
        return allocations.length
          ? allocations
          : [
              {
                resource_code: row.resource_code,
                lot_number: '',
                actual_quantity: 0,
              },
            ];
      }),
    },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'consumptions',
  });
  const consumptions = useWatch({ control, name: 'consumptions' });
  const materialStep = requirements.length > 0;
  if (action === 'return') {
    return (
      <ReturnToQueueForm
        code={order.order_code}
        execution={execution}
        cancel={() => {
          setAction(null);
          requestAnimationFrame(() => returnButton.current?.focus());
        }}
      />
    );
  }
  return (
    <section
      className={cn(
        'grid gap-3 p-4 border border-medical-cyan rounded-lg bg-surface',
        '[&_h3]:text-[16px] [&_.section-heading>span]:text-[11px] [&_form>.button]:w-full'
      )}
    >
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <h3>
          {materialStep
            ? 'Confirm Material Consumption & Advance'
            : 'Verify Step & Advance'}
        </h3>
        <span className="font-mono text-primary">
          {final
            ? 'Final UDI dispatch'
            : `Step ${sequence} → Step ${sequence + 1}`}
        </span>
      </div>
      <form
        className="grid gap-3.5"
        onSubmit={handleSubmit((values) =>
          mutation.mutate({
            ...values,
            qa_verified: true,
            execution_id: execution.id,
          })
        )}
      >
        {!materialStep && (
          <p className="text-muted">No physical stock consumed at this stage</p>
        )}
        {materialStep && (
          <div
            className={cn(
              'py-2.5 px-3 border border-line rounded-md flex justify-between gap-2 bg-white',
              '[&>span]:text-muted [&>span]:text-[11px] [&_strong]:text-[12px]'
            )}
          >
            <span>Required Material</span>
            <strong className="font-mono">
              {requirements
                .map(
                  (material) =>
                    `${amount(material.reserved_quantity ?? material.baseline_quantity, material.unit)} ${materialShortName(material.name)}`
                )
                .join(' · ')}
            </strong>
          </div>
        )}
        {requirements.map((material) => {
          const rows = fields.flatMap((row, index) =>
            row.resource_code === material.resource_code ? [{ row, index }] : []
          );
          const booked = consumptions.filter(
            (item) => item.resource_code === material.resource_code
          );
          const unused = material.lot_options?.find(
            (lot) => !booked.some((item) => item.lot_number === lot.lot_number)
          );
          const required = Number(
            material.reserved_quantity ?? material.baseline_quantity
          );
          const allocated =
            booked.reduce(
              (sum, entry) =>
                sum + Math.round(Number(entry.actual_quantity || 0) * 100),
              0
            ) / 100;
          return (
            <fieldset
              className="min-w-[0] grid gap-[5px] [&_h4]:text-[12px] [&_h4]:font-semibold [&_.text-link:disabled]:opacity-[0.45]"
              key={material.resource_code}
              aria-label={`${material.name} lot allocations`}
            >
              <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
                <h4>Material Lot Allocations *</h4>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-primary font-[650] text-[12px] whitespace-nowrap hover:underline"
                  disabled={!unused}
                  onClick={() => {
                    if (unused)
                      append(
                        {
                          resource_code: material.resource_code,
                          lot_number: unused.lot_number,
                          actual_quantity: '',
                        },
                        {
                          focusName: `consumptions.${fields.length}.actual_quantity`,
                        }
                      );
                  }}
                >
                  <Plus size={14} />
                  Add Lot
                </button>
              </div>
              {rows.map(({ row, index }, position) => {
                const label = `Material Lot #${position + 1}`;
                const options = (material.lot_options ?? []).map((lot) => ({
                  value: lot.lot_number,
                  label: `${lot.lot_number} (${amount(lot.deductible_quantity, material.unit)} usable)`,
                  disabled: consumptions.some(
                    (item, other) =>
                      other !== index &&
                      item.resource_code === row.resource_code &&
                      item.lot_number === lot.lot_number
                  ),
                }));
                return (
                  <div
                    className={cn(
                      'grid grid-cols-[minmax(0,_1fr)_minmax(65px,_20%)_20px] gap-[5px] items-start p-1 bg-white border',
                      'border-line rounded-md',
                      '[&_.select-trigger]:min-h-[30px] [&_.select-trigger]:py-1 [&_.select-trigger]:text-[12px]',
                      '[&_.select-trigger]:rounded [&_.select-trigger]:bg-surface [&_.field_.ui-input]:min-h-[30px]',
                      '[&_.field_.ui-input]:py-1 [&_.field_.ui-input]:text-[12px] [&_.field_.ui-input]:rounded',
                      '[&_.field_.ui-input]:bg-surface'
                    )}
                    key={row.id}
                  >
                    <Field
                      label=""
                      error={errors.consumptions?.[index]?.lot_number?.message}
                    >
                      <Controller
                        control={control}
                        name={`consumptions.${index}.lot_number`}
                        render={({ field, fieldState }) => (
                          <SelectControl
                            aria-label={label}
                            aria-invalid={fieldState.invalid}
                            placeholder="Select a material lot"
                            options={options}
                            value={field.value}
                            onValueChange={field.onChange}
                            onBlur={field.onBlur}
                            ref={field.ref}
                          />
                        )}
                      />
                    </Field>
                    <Field
                      label=""
                      error={
                        errors.consumptions?.[index]?.actual_quantity?.message
                      }
                    >
                      <Input
                        type="hidden"
                        {...register(`consumptions.${index}.resource_code`)}
                      />
                      <span
                        className={cn(
                          'flex items-center relative',
                          '[&_.ui-input]:px-[8px_28px] [&_.ui-input]:[appearance:textfield]',
                          '[&_input::-webkit-inner-spin-button]:appearance-none',
                          '[&_input::-webkit-outer-spin-button]:appearance-none [&_small]:absolute [&_small]:right-1.5',
                          '[&_small]:pointer-events-none [&_small]:m-0 [&_small]:text-[10px]'
                        )}
                      >
                        <Input
                          aria-label={`Quantity for lot ${position + 1} (${material.unit})`}
                          type="number"
                          min="0"
                          step={material.unit === 'units' ? 1 : 0.01}
                          {...register(`consumptions.${index}.actual_quantity`)}
                        />
                        <small aria-hidden="true">{material.unit}</small>
                      </span>
                    </Field>
                    <button
                      type="button"
                      className="min-h-[30px] grid place-items-center disabled:opacity-[0.35]"
                      aria-label={`Remove lot ${position + 1}`}
                      disabled={rows.length === 1}
                      onClick={() => remove(index)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })}
              <div
                className="flex items-center justify-between gap-[5px] py-1.5 px-2 text-[11px] rounded-[5px] bg-[#eef2f7]"
                aria-live="polite"
              >
                <span>
                  Total Allocated ({rows.length}{' '}
                  {rows.length === 1 ? 'lot' : 'lots'})
                </span>
                <strong
                  className={cn(
                    'font-mono',
                    allocated === required ? 'text-success' : 'text-warning'
                  )}
                >
                  {amount(allocated, material.unit)} /{' '}
                  {amount(required, material.unit)}
                </strong>
              </div>
            </fieldset>
          );
        })}
        {errors.consumptions?.root?.message && (
          <p role="alert" className="text-danger">
            {errors.consumptions.root.message}
          </p>
        )}
        <FormError error={mutation.error} />
        <Button
          type="submit"
          disabled={mutation.isPending || action === 'hold'}
          aria-description="Records operator verification"
        >
          {final
            ? 'Confirm Consumption & Generate UDI'
            : materialStep
              ? 'Confirm Consumption & Advance'
              : 'Confirm QA & Advance'}{' '}
          <ArrowRight size={16} />
        </Button>
      </form>
      <div className="grid gap-2 border-t border-line pt-2">
        {action === 'hold' ? (
          <HoldForm
            code={order.order_code}
            executionId={execution.id}
            cancel={() => setAction(null)}
          />
        ) : (
          <>
            <Button
              variant="warning"
              onClick={() => setAction('hold')}
              disabled={mutation.isPending}
            >
              <CirclePause size={15} aria-hidden="true" />
              Place on Quality Hold
            </Button>
            <Button
              ref={returnButton}
              variant="outline"
              onClick={() => setAction('return')}
              disabled={mutation.isPending}
            >
              <Undo2 size={15} aria-hidden="true" />
              Return to queue
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
