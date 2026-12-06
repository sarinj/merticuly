import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import type { z } from 'zod';
import type { Execution, OrderDetail } from '@/services/order/interface';
import { useStartStepMutation } from '@/services/order/query/orderMutation';
import { startStepSchema } from './stepActionSchemas';
import { Button } from '@/components/ui/button';
import { SelectControl } from '@/components/ui/select';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

interface StartStepProps {
  order: OrderDetail;
  execution: Execution;
}

export function StartStep({ order, execution }: StartStepProps) {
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
  const hasAvailableSelection = available.some(
    (station) => station.code === selected
  );
  const occupiedCount = order.stations.filter(
    (station) => station.occupied
  ).length;
  const full =
    !available.length ||
    occupiedCount >= order.current_step.max_concurrent_capacity;
  const deficits =
    execution.requirements?.filter((row) => Number(row.deficit) > 0) ?? [];
  const blocked = full || deficits.length > 0;
  return (
    <section
      className={cn(
        'grid gap-3 p-4 border border-medical-cyan rounded-lg bg-surface',
        '[&_h3]:text-[16px] [&_.section-heading>span]:text-[11px] [&_form>.button]:w-full'
      )}
    >
      <h3>Start Step &amp; Lock Reservation</h3>
      {blocked && (
        <div
          className={cn(
            'flex items-start gap-2 rounded-md py-[9px] px-2.5 text-[12px]',
            "[&[role='alert']]:block [&_svg]:shrink-0 [&.danger]:bg-red-soft [&.danger]:text-danger",
            '[&.warning]:bg-amber-soft [&.warning]:text-warning',
            'danger'
          )}
          role="status"
        >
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
                {amount(row.allocatable_unreserved, row.unit)} available.
              </div>
            ))}
          </div>
        </div>
      )}
      <form
        className="grid gap-3.5"
        onSubmit={handleSubmit((values) =>
          mutation.mutate({ ...values, execution_id: execution.id })
        )}
      >
        <div className="form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]">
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
                  value={hasAvailableSelection ? field.value : ''}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
        </div>
        {execution.requirements?.length ? (
          <div
            className={cn(
              'resource-pills flex flex-wrap gap-1 items-center',
              '[&>span:not(.badge)]:whitespace-nowrap [&>span:not(.badge)]:py-0.5 [&>span:not(.badge)]:px-1.5',
              '[&>span:not(.badge)]:bg-[#f1f5f9] [&>span:not(.badge)]:text-[#334155] [&>span:not(.badge)]:rounded',
              '[&>span:not(.badge)]:text-[11px] [&>span:not(.badge)]:font-mono',
              '[&>span.deficit:not(.badge)]:bg-red-soft [&>span.deficit:not(.badge)]:text-danger'
            )}
          >
            {execution.requirements.map((row) => (
              <span key={row.resource_code}>
                {amount(row.baseline_quantity, row.unit)} {row.name}
                {row.timing === 'COMPLETE' && ' · allocated at completion'}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-muted">
            No material reservation is needed for this stage.
          </p>
        )}
        <FormError error={mutation.error} />
        <Button
          type="submit"
          disabled={mutation.isPending || blocked || !hasAvailableSelection}
        >
          Start Step &amp; Lock Reservation <ArrowRight size={16} />
        </Button>
      </form>
    </section>
  );
}
