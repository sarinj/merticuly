import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CirclePause } from 'lucide-react';
import type { z } from 'zod';
import type { OrderDetail } from '@/services/order/interface';
import { useResolveHoldMutation } from '@/services/order/query/orderMutation';
import { reworkOrderSchema } from './stepActionSchemas';
import { Button } from '@/components/ui/button';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Field, FormError } from '@/components/ui/forms';
import { cn } from '@/lib/utils';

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
      className="grid gap-3.5 p-3 rounded-md border border-[#fcd34d] bg-[#fffbeb]"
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
      <div className="flex flex-wrap justify-end gap-2">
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
    <section
      className={cn(
        'grid gap-3 p-4 border rounded-lg bg-surface',
        '[&_h3]:text-[16px] [&_.section-heading>span]:text-[11px] [&_form>.button]:w-full',
        'border-[#fbbf24]'
      )}
    >
      <h3>Resolve Quality Hold</h3>
      <div
        className={cn(
          'flex items-start gap-2 rounded-md py-[9px] px-2.5 text-[12px]',
          "[&[role='alert']]:block [&_svg]:shrink-0 [&.danger]:bg-red-soft [&.danger]:text-danger",
          '[&.warning]:bg-amber-soft [&.warning]:text-warning',
          'warning'
        )}
      >
        <CirclePause size={17} />
        {execution?.hold_reason} · Logged by {execution?.held_by_operator}
      </div>
      <p className="text-muted">
        Station and reservations stay assigned while this order is on hold.
      </p>
      {rework ? (
        <ReworkForm order={order} cancel={() => setRework(false)} />
      ) : (
        <div className="grid gap-3.5">
          <FormError error={mutation.error} />
          <div className="flex flex-wrap justify-end gap-2">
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
