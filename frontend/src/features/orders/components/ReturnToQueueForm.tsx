import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/forms';
import { Textarea } from '@/components/ui/textarea';
import type { Execution } from '@/services/order/interface';
import { useReturnToQueueMutation } from '@/services/order/query/orderMutation';
import { returnToQueueSchema } from './stepActionSchemas';

interface ReturnToQueueFormProps {
  code: string;
  execution: Execution;
  cancel: () => void;
}

export function ReturnToQueueForm({
  code,
  execution,
  cancel,
}: ReturnToQueueFormProps) {
  const mutation = useReturnToQueueMutation(code);
  const confirmationError = useId();
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<
    z.input<typeof returnToQueueSchema>,
    unknown,
    z.output<typeof returnToQueueSchema>
  >({
    resolver: zodResolver(returnToQueueSchema),
    defaultValues: { reason: '', work_not_started: false },
  });
  useEffect(() => {
    setFocus('reason');
  }, [setFocus]);

  return (
    <form
      aria-label="Return to queue"
      className="grid gap-3.5 rounded-lg border border-line bg-surface p-4"
      onSubmit={handleSubmit((values) =>
        mutation.mutate({ ...values, execution_id: execution.id })
      )}
    >
      <h3>Return to queue</h3>
      <p className="text-muted">
        This frees {execution.station_code} and releases any reserved lots. The
        order keeps its place in this step’s queue.
      </p>
      <Field label="Return reason" error={errors.reason?.message}>
        <Textarea
          rows={2}
          maxLength={240}
          aria-required="true"
          aria-invalid={!!errors.reason}
          {...register('reason')}
        />
      </Field>
      <div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            aria-required="true"
            aria-invalid={!!errors.work_not_started}
            aria-describedby={
              errors.work_not_started ? confirmationError : undefined
            }
            className="mt-0.5 size-4 shrink-0 accent-primary"
            {...register('work_not_started')}
          />
          I confirm that work on this step has not begun.
        </label>
        {errors.work_not_started && (
          <p
            id={confirmationError}
            role="alert"
            className="mt-1 text-xs text-danger"
          >
            {errors.work_not_started.message}
          </p>
        )}
      </div>
      <FormError error={mutation.error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          onClick={cancel}
          disabled={mutation.isPending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          Confirm return to queue
        </Button>
      </div>
    </form>
  );
}
