'use client';

import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck, CirclePlus, TriangleAlert } from 'lucide-react';
import type { z } from 'zod';
import { implants, type Implant } from '@/services/order/interface';
import {
  materialShortNames,
  type Analytics,
  type Pool,
  type ResourceCode,
} from '@/services/resource/interface';
import { useResourceAnalyticsQuery } from '@/services/resource/query/useResourceAnalyticsQuery';
import { useCreateOrderMutation } from '@/services/order/query/orderMutation';
import { createOrderSchema } from './createOrderSchema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { SelectControl } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Overlay } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/forms';
import { amount, Badge, QueryMessage } from '@/components/ui/mes';

const implantOptions = Object.entries(implants).map(([value, label]) => ({
  value,
  label,
}));

const categoryLabels: Record<Pool['category'], string> = {
  RAW_BIOMATERIAL: 'Raw Biomaterial',
  STERILE_CONSUMABLE: 'Sterilization Consumable',
  PACKAGING_KIT: 'Packaging Consumable',
};

interface FeasibilityProps {
  data: Analytics;
  implant: Implant;
}

function Feasibility({ data, implant }: FeasibilityProps) {
  const rows = data.recipe_matrix[implant] ?? [];
  const totals = new Map<ResourceCode, number>();
  const firstShortStep = new Map<ResourceCode, number>();
  const pools = new Map(data.resource_pools.map((pool) => [pool.code, pool]));
  for (const row of rows) {
    const total =
      (totals.get(row.resource_code) ?? 0) +
      Math.round(Number(row.baseline_quantity) * 100);
    totals.set(row.resource_code, total);
    const pool = pools.get(row.resource_code);
    if (
      pool &&
      total > Math.round(Number(pool.unreserved_available) * 100) &&
      !firstShortStep.has(row.resource_code)
    ) {
      firstShortStep.set(row.resource_code, row.step_sequence);
    }
  }
  return (
    <section className="estimate material-estimate">
      <h3>Estimated Material Allocation (Steps 1–5)</h3>
      <div className="estimate-feasibility" aria-live="polite">
        {!firstShortStep.size && (
          <Badge tone="green">
            <CircleCheck size={13} /> Sufficient Stock Available
          </Badge>
        )}
        {[...firstShortStep].map(([code, step]) => {
          const pool = pools.get(code);
          if (!pool) return null;
          const needed = rows
            .filter(
              (row) => row.resource_code === code && row.step_sequence <= step
            )
            .reduce(
              (sum, row) =>
                sum + Math.round(Number(row.baseline_quantity) * 100),
              0
            );
          const deficit =
            (needed - Math.round(Number(pool.unreserved_available) * 100)) /
            100;
          return (
            <Badge tone="amber" key={code}>
              <TriangleAlert size={13} /> Low {materialShortNames[code]} Stock:{' '}
              {amount(pool.unreserved_available, pool.unit)} Avail (Replenish +
              {amount(deficit, pool.unit)} before Step {step})
            </Badge>
          );
        })}
      </div>
      <div className="estimate-values">
        {data.resource_pools
          .filter((pool) => totals.has(pool.code))
          .map((pool) => {
            const quantity = (totals.get(pool.code) ?? 0) / 100;
            return (
              <div key={pool.code}>
                <small>{categoryLabels[pool.category]}</small>
                <strong className="mono">
                  {pool.unit === 'g'
                    ? `${amount(quantity, pool.unit)} ${materialShortNames[pool.code]}`
                    : `${quantity} ${pool.name}`}
                </strong>
              </div>
            );
          })}
      </div>
    </section>
  );
}

interface CreateOrderModalProps {
  close: () => void;
}

export function CreateOrderModal({ close }: CreateOrderModalProps) {
  const analytics = useResourceAnalyticsQuery();
  const mutation = useCreateOrderMutation();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.infer<typeof createOrderSchema>>({
    resolver: zodResolver(createOrderSchema),
    defaultValues: {
      case_reference: '',
      hospital_code: '',
      implant_category: 'CRANIAL_TI',
      target_delivery_date: '',
      priority: 'STANDARD',
    },
  });
  const implant = useWatch({ control, name: 'implant_category' });
  const caseReference = useWatch({ control, name: 'case_reference' });
  return (
    <Overlay
      title="Create New Manufacturing Order"
      wide
      close={close}
      description="PDPA/HIPAA anonymized intake · Enters Step 1 queue and checks Steps 1–5 material stock feasibility"
    >
      <form
        className="dialog-body form-stack"
        onSubmit={handleSubmit((values) =>
          mutation.mutate(values, { onSuccess: close })
        )}
      >
        <div className="form-grid">
          <Field
            label="Anonymized Patient / Case Ref *"
            error={errors.case_reference?.message}
            hint={
              /^CASE-TH-\d{4}$/.test(caseReference) ? (
                <span className="text-success">
                  Valid anonymized token format
                </span>
              ) : undefined
            }
          >
            <Input placeholder="CASE-TH-4092" {...register('case_reference')} />
          </Field>
          <Field
            label="Surgeon / Hospital Code *"
            error={errors.hospital_code?.message}
            hint="Authorized surgical center code"
          >
            <Input placeholder="BH-NEURO-04" {...register('hospital_code')} />
          </Field>
          <Field
            label="Implant Category *"
            error={errors.implant_category?.message}
          >
            <Controller
              control={control}
              name="implant_category"
              render={({ field, fieldState }) => (
                <SelectControl
                  aria-label="Implant Category"
                  aria-invalid={fieldState.invalid}
                  options={implantOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
          <Field
            label="Target Surgical Delivery Date *"
            error={errors.target_delivery_date?.message}
          >
            <Controller
              control={control}
              name="target_delivery_date"
              render={({ field, fieldState }) => (
                <DatePicker
                  label="Target Surgical Delivery Date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  invalid={fieldState.invalid}
                />
              )}
            />
          </Field>
        </div>
        <fieldset>
          <legend>Priority Level</legend>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <RadioGroup
                aria-label="Priority Level"
                className="form-grid"
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              >
                <label className="radio-card">
                  <RadioGroupItem ref={field.ref} value="URGENT" />
                  <span>
                    Urgent Surgery
                    <small>Prioritized at top of step queues</small>
                  </span>
                </label>
                <label className="radio-card">
                  <RadioGroupItem value="STANDARD" />
                  <span>
                    Standard Queue<small>Normal FIFO step queue</small>
                  </span>
                </label>
              </RadioGroup>
            )}
          />
        </fieldset>
        {analytics.data ? (
          <Feasibility data={analytics.data} implant={implant} />
        ) : (
          <QueryMessage
            error={analytics.error}
            retry={() => void analytics.refetch()}
          />
        )}
        <FormError error={mutation.error} />
        <div className="modal-footer">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            <CirclePlus size={17} />
            Create Manufacturing Order
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
