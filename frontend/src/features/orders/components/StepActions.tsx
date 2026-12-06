'use client';

import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CirclePause, LockKeyhole, Plus, X } from 'lucide-react';
import type { z } from 'zod';
import { materialShortNames } from '@/services/resource/interface';
import type { OrderDetail, Requirement } from '@/services/order/interface';
import {
  useCompleteStepMutation,
  useHoldOrderMutation,
  useResolveHoldMutation,
  useStartStepMutation,
} from '@/services/order/query/orderMutation';
import {
  completeStepSchema,
  holdOrderSchema,
  reworkOrderSchema,
  startStepSchema,
} from './stepActionSchemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';

interface StartStepProps {
  order: OrderDetail;
}

export function StartStep({ order }: StartStepProps) {
  const mutation = useStartStepMutation(order.order_code);
  const available = order.stations.filter(
    (station) => !station.occupied && !station.is_down
  );
  const {
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.infer<typeof startStepSchema>>({
    resolver: zodResolver(startStepSchema),
    defaultValues: { station_code: available[0]?.code ?? '' },
  });
  const selected = useWatch({ control, name: 'station_code' });
  const occupiedCount = order.stations.filter(
    (station) => station.occupied
  ).length;
  const full =
    !available.length ||
    occupiedCount >= order.current_step.max_concurrent_capacity;
  const deficits =
    order.current_execution?.requirements?.filter(
      (row) => Number(row.deficit) > 0
    ) ?? [];
  const blocked = full || deficits.length > 0;
  return (
    <section className="action-panel">
      <h3>Start Step &amp; Lock Reservation</h3>
      {blocked && (
        <div className="notice danger" role="status">
          <LockKeyhole size={16} />
          <div>
            {full && (
              <div>
                No capacity available at this step. {occupiedCount}/
                {order.current_step.max_concurrent_capacity} stations occupied.
              </div>
            )}
            {deficits.map((row) => (
              <div key={row.resource_code}>
                {row.name} needs {amount(row.baseline_quantity, row.unit)}.{' '}
                {amount(row.unreserved_available, row.unit)} available.
              </div>
            ))}
          </div>
        </div>
      )}
      <form
        className="form-stack"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
      >
        <div className="form-grid">
          <Field label="Available Station" error={errors.station_code?.message}>
            <Controller
              control={control}
              name="station_code"
              render={({ field, fieldState }) => (
                <SelectControl
                  aria-label="Available Station"
                  aria-invalid={fieldState.invalid}
                  placeholder="Select a station"
                  options={order.stations.map((station) => ({
                    value: station.code,
                    label: `${station.code} (${station.is_down ? 'Down' : station.occupied ? 'Occupied' : 'Available'})`,
                    disabled: station.occupied || station.is_down,
                  }))}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
        </div>
        {order.current_execution?.requirements?.length ? (
          <div className="resource-pills">
            {order.current_execution.requirements.map((row) => (
              <span key={row.resource_code}>
                {amount(row.baseline_quantity, row.unit)} {row.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="muted">
            No material reservation is needed for this stage.
          </p>
        )}
        <FormError error={mutation.error} />
        <Button
          type="submit"
          disabled={
            mutation.isPending ||
            blocked ||
            !available.some((station) => station.code === selected)
          }
        >
          Start Step &amp; Lock Reservation <ArrowRight size={16} />
        </Button>
      </form>
    </section>
  );
}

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
      className="form-stack hold-form"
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
      <div className="form-buttons">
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
  const mutation = useCompleteStepMutation(order.order_code);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<
    z.input<typeof completeStepSchema>,
    unknown,
    z.infer<typeof completeStepSchema>
  >({
    resolver: zodResolver(completeStepSchema),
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
    <section className="action-panel">
      <div className="section-heading">
        <h3>
          {materialStep
            ? 'Confirm Material Consumption & Advance'
            : 'Verify Step & Advance'}
        </h3>
        <span className="mono text-primary">
          {final
            ? 'Final UDI dispatch'
            : `Step ${sequence} → Step ${sequence + 1}`}
        </span>
      </div>
      <form
        className="form-stack"
        onSubmit={handleSubmit((values) =>
          mutation.mutate({ ...values, qa_verified: true })
        )}
      >
        {!materialStep && (
          <p className="muted">No physical stock consumed at this stage</p>
        )}
        {materialStep && (
          <div className="required-material">
            <span>Required Material</span>
            <strong className="mono">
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
              className="lot-allocations"
              key={material.resource_code}
              aria-label={`${material.name} lot allocations`}
            >
              <div className="section-heading">
                <h4>Material Lot Allocations *</h4>
                <button
                  type="button"
                  className="text-link"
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
                  <div className="lot-allocation-row" key={row.id}>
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
                      <span className="lot-allocation-quantity">
                        <Input
                          aria-label={`Quantity for lot ${position + 1} (${material.unit})`}
                          type="number"
                          min="0"
                          step="0.01"
                          {...register(`consumptions.${index}.actual_quantity`)}
                        />
                        <small aria-hidden="true">{material.unit}</small>
                      </span>
                    </Field>
                    <button
                      type="button"
                      className="lot-allocation-remove"
                      aria-label={`Remove lot ${position + 1}`}
                      disabled={rows.length === 1}
                      onClick={() => remove(index)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })}
              <div className="lot-allocation-total" aria-live="polite">
                <span>
                  Total Allocated ({rows.length}{' '}
                  {rows.length === 1 ? 'lot' : 'lots'})
                </span>
                <strong
                  className={`mono ${allocated === required ? 'text-success' : 'text-warning'}`}
                >
                  {amount(allocated, material.unit)} /{' '}
                  {amount(required, material.unit)}
                </strong>
              </div>
            </fieldset>
          );
        })}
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
      <div className="hold-section">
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

interface ReworkFormProps {
  order: OrderDetail;
  cancel: () => void;
}

function ReworkForm({ order, cancel }: ReworkFormProps) {
  const schema = reworkOrderSchema(order.current_step.sequence_number);
  const mutation = useResolveHoldMutation(order.order_code);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { target_step_sequence: '' },
  });
  return (
    <form
      className="form-stack hold-form"
      onSubmit={handleSubmit((values) =>
        mutation.mutate({ ...values, action: 'REWORK' })
      )}
    >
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
                    step.sequence_number < order.current_step.sequence_number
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
      <FormError error={mutation.error} />
      <div className="form-buttons">
        <Button variant="outline" onClick={cancel}>
          Cancel
        </Button>
        <Button variant="warning" type="submit" disabled={mutation.isPending}>
          Confirm Rework
        </Button>
      </div>
    </form>
  );
}

interface ResolveHoldProps {
  order: OrderDetail;
}

export function ResolveHold({ order }: ResolveHoldProps) {
  const [rework, setRework] = useState(false);
  const mutation = useResolveHoldMutation(order.order_code);
  const execution = order.current_execution;
  return (
    <section className="action-panel hold-panel">
      <h3>Resolve Quality Hold</h3>
      <div className="notice warning">
        <CirclePause size={17} />
        {execution?.hold_reason} · Logged by {execution?.held_by_operator}
      </div>
      <p className="muted">
        Station and reservations stay assigned while this order is on hold.
      </p>
      {rework ? (
        <ReworkForm order={order} cancel={() => setRework(false)} />
      ) : (
        <div className="form-stack">
          <FormError error={mutation.error} />
          <div className="form-buttons">
            <Button
              onClick={() => mutation.mutate({ action: 'RESUME' })}
              disabled={mutation.isPending}
            >
              Resume Current Step
            </Button>
            {order.current_step.sequence_number > 1 && (
              <Button
                variant="warning"
                disabled={mutation.isPending}
                onClick={() => setRework(true)}
              >
                Send Back to Rework
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
