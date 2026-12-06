import { useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import type { OrderDetail } from '@/services/order/interface';
import type { Resolution } from '@/services/order/orderApi';
import { useResolveHoldMutation } from '@/services/order/query/orderMutation';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { reworkOrderSchema } from './stepActionSchemas';

interface HoldSignoffFormProps {
  action: Resolution['action'];
  order: OrderDetail;
  executionId: number;
  cancel: () => void;
}

export function HoldSignoffForm({
  action,
  order,
  executionId,
  cancel,
}: HoldSignoffFormProps) {
  const rework = action === 'REWORK';
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const mutation = useResolveHoldMutation(order.order_code, () => ({
    username: username.current?.value.trim() ?? '',
    password: password.current?.value ?? '',
  }));
  const schema = reworkOrderSchema(order.current_step.sequence_number);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: rework ? zodResolver(schema) : undefined,
    defaultValues: { target_step_sequence: '' },
  });

  return (
    <form
      className="grid gap-3.5 p-3 rounded-md border border-[#fcd34d] bg-[#fffbeb]"
      onSubmit={handleSubmit((values) =>
        mutation.mutate(
          rework
            ? { ...values, action: 'REWORK', execution_id: executionId }
            : { action: 'RESUME', execution_id: executionId }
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
