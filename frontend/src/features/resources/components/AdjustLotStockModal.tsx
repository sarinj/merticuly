'use client';

import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck } from 'lucide-react';
import type { z } from 'zod';
import type { InventoryPool } from '@/services/resource/interface';
import { useAdjustStockMutation } from '@/services/resource/query/resourceMutation';
import { adjustmentReasons, adjustStockSchema } from './adjustStockSchema';
import { Button } from '@/components/ui/button';
import { Overlay } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import { amount } from '@/components/ui/mes';
import { SelectControl } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const reasonLabels: Record<(typeof adjustmentReasons)[number], string> = {
  CYCLE_COUNT: 'Cycle Count Variance',
  SCRAP: 'Scrap / Damage',
  OTHER: 'Other Stock Correction',
};

interface AdjustLotStockModalProps {
  pools: InventoryPool[];
  close: () => void;
}

export function AdjustLotStockModal({
  pools,
  close,
}: AdjustLotStockModalProps) {
  const mutation = useAdjustStockMutation();
  const first = pools.find((pool) => pool.lots.some((lot) => !lot.closed));
  const openingLot = first?.lots.find((lot) => !lot.closed);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<
    z.input<typeof adjustStockSchema>,
    unknown,
    z.infer<typeof adjustStockSchema>
  >({
    resolver: zodResolver(adjustStockSchema),
    defaultValues: {
      resource_code: first?.code,
      lot_number: openingLot?.lot_number ?? '',
      expected_unreserved: openingLot?.unreserved_available ?? 0,
      new_unreserved: '',
      reason: 'CYCLE_COUNT',
      note: '',
    },
  });
  const [code, number, expected, next] = useWatch({
    control,
    name: [
      'resource_code',
      'lot_number',
      'expected_unreserved',
      'new_unreserved',
    ],
  });
  const pool = pools.find((item) => item.code === code);
  const lots = pool?.lots.filter((lot) => !lot.closed) ?? [];
  const lot = lots.find((item) => item.lot_number === number);
  const stale =
    lot !== undefined && Number(lot.unreserved_available) !== Number(expected);
  const delta =
    next === ''
      ? null
      : Math.round((Number(next) - Number(expected)) * 100) / 100;

  function selectLot(lotNumber: string, quantity: string | number) {
    setValue('lot_number', lotNumber, { shouldValidate: true });
    setValue('expected_unreserved', quantity);
    setValue('new_unreserved', '');
    mutation.reset();
  }

  return (
    <Overlay
      title="Adjust Lot Stock"
      description="Log a cycle count or scrap correction in the Stock Movement Ledger."
      close={close}
    >
      <form
        className="p-6 mobile:p-4 grid gap-3.5"
        onSubmit={handleSubmit((values) =>
          mutation.mutate(values, { onSuccess: close })
        )}
      >
        <div className="form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]">
          <Field label="Material Pool *" error={errors.resource_code?.message}>
            <Controller
              control={control}
              name="resource_code"
              render={({ field }) => (
                <SelectControl
                  aria-label="Material Pool"
                  options={pools.map((item) => ({
                    value: item.code,
                    label: item.name,
                  }))}
                  value={field.value ?? ''}
                  onValueChange={(value) => {
                    field.onChange(value);
                    const available = pools
                      .find((item) => item.code === value)
                      ?.lots.find((item) => !item.closed);
                    selectLot(
                      available?.lot_number ?? '',
                      available?.unreserved_available ?? 0
                    );
                  }}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
          <Field label="Active Lot # *" error={errors.lot_number?.message}>
            <Controller
              control={control}
              name="lot_number"
              render={({ field }) => (
                <SelectControl
                  aria-label="Active Lot"
                  placeholder="No active lots"
                  value={field.value}
                  options={lots.map((item) => ({
                    value: item.lot_number,
                    label: `${item.lot_number} (${amount(item.unreserved_available, pool?.unit ?? 'g')})`,
                  }))}
                  onValueChange={(value) => {
                    const choice = lots.find(
                      (item) => item.lot_number === value
                    );
                    if (choice) selectLot(value, choice.unreserved_available);
                  }}
                  onBlur={field.onBlur}
                  ref={field.ref}
                />
              )}
            />
          </Field>
        </div>
        {pool && lot && (
          <dl
            className={cn(
              'py-2.5 px-3 border border-line rounded-md bg-surface',
              '[&_dt]:text-muted [&_dt]:text-[11px] [&_dd]:font-[650] [&_dd]:text-[18px] [&_dd]:font-mono',
              'form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]'
            )}
          >
            <div>
              <dt>Current Unreserved</dt>
              <dd>{amount(lot.unreserved_available, pool.unit)}</dd>
            </div>
            <div>
              <dt>Reserved by Active Steps</dt>
              <dd className="text-warning">
                {amount(lot.reserved_quantity, pool.unit)}
              </dd>
            </div>
          </dl>
        )}
        {stale && lot && (
          <div
            className={cn(
              'flex items-start gap-2 rounded-md py-[9px] px-2.5 text-[12px]',
              "[&[role='alert']]:block [&_svg]:shrink-0 [&.danger]:bg-red-soft [&.danger]:text-danger",
              '[&.warning]:bg-amber-soft [&.warning]:text-warning',
              'warning'
            )}
          >
            Stock changed while you were editing.
            <Button
              variant="outline"
              size="small"
              onClick={() => {
                setValue('expected_unreserved', lot.unreserved_available);
                mutation.reset();
              }}
            >
              Use latest balance
            </Button>
          </div>
        )}
        <div className="form-grid grid gap-[12px_16px] grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)]">
          <Field
            label={`New Unreserved Count${pool ? ` (${pool.unit})` : ''} *`}
            error={errors.new_unreserved?.message}
          >
            <Input
              type="number"
              step={pool?.unit === 'units' ? 1 : 0.01}
              min="0"
              {...register('new_unreserved')}
            />
          </Field>
          <div>
            <label
              className="grid gap-1 text-[12px] font-semibold"
              htmlFor="net-variance"
            >
              Net Variance
            </label>
            <output
              id="net-variance"
              className={cn(
                'block min-h-9 rounded-md border border-line bg-surface px-3 py-[7px] font-mono',
                delta !== null &&
                  delta < 0 &&
                  'border-amber-400 bg-amber-50 text-warning',
                delta !== null &&
                  delta > 0 &&
                  'border-emerald-200 bg-emerald-50 text-success'
              )}
            >
              {pool && delta !== null
                ? `${delta > 0 ? '+' : ''}${amount(delta, pool.unit)}`
                : '—'}
            </output>
          </div>
        </div>
        <Field label="Adjustment Reason *" error={errors.reason?.message}>
          <Controller
            control={control}
            name="reason"
            render={({ field }) => (
              <SelectControl
                aria-label="Adjustment Reason"
                options={adjustmentReasons.map((value) => ({
                  value,
                  label: reasonLabels[value],
                }))}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </Field>
        <Field label="Audit Note" error={errors.note?.message}>
          <Textarea rows={2} {...register('note')} />
        </Field>
        <FormError error={mutation.error} />
        <div className="[border-top:1px_solid_var(--line)] pt-2 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={mutation.isPending || !lot || stale || delta === 0}
          >
            <CircleCheck size={17} />
            Update Balance
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
