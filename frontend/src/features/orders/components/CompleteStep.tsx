import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CirclePause, Plus, X } from 'lucide-react';
import type { z } from 'zod';
import { materialShortNames } from '@/services/resource/interface';
import type { OrderDetail, Requirement } from '@/services/order/interface';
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

interface HoldFormProps {
  code: string;
  cancel: () => void;
}

function HoldForm({ code, cancel }: HoldFormProps) {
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
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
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
        <Button variant="outline" onClick={cancel}>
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
  requirements: Requirement[];
}

export function CompleteStep({ order, requirements }: CompleteStepProps) {
  const [hold, setHold] = useState(false);
  const sequence = order.current_step.sequence_number;
  const final = sequence === 5;
  const schema = final ? dispatchSchema : completeStepSchema;
  const mutation = useCompleteStepMutation(order.order_code);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      consumptions: requirements.flatMap((row) =>
        Object.entries(row.reserved_lots).map(([lot, quantity]) => ({
          resource_code: row.resource_code,
          lot_number: lot,
          actual_quantity: Number(quantity),
        }))
      ),
    },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'consumptions',
  });
  const consumptions = useWatch({ control, name: 'consumptions' });
  const materialStep = requirements.length > 0;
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
          mutation.mutate({ ...values, qa_verified: true })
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
                    `${amount(material.reserved_quantity ?? material.baseline_quantity, material.unit)} ${materialShortNames[material.resource_code]}`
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
          disabled={mutation.isPending || hold}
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
      <div className="[border-top:1px_solid_var(--line)] pt-2 [&>.button]:w-full">
        {hold ? (
          <HoldForm code={order.order_code} cancel={() => setHold(false)} />
        ) : (
          <Button
            variant="warning"
            onClick={() => setHold(true)}
            disabled={mutation.isPending}
          >
            <CirclePause size={15} />
            Place on Quality Hold
          </Button>
        )}
      </div>
    </section>
  );
}
