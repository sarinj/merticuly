'use client';

import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { PlusSquare } from 'lucide-react';
import type { Pool } from '@/services/resource/interface';
import { useReplenishResourceMutation } from '@/services/resource/query/resourceMutation';
import { replenishResourceSchema } from './replenishResourceSchema';
import { Overlay } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';

interface ReplenishResourceModalProps {
  pools: Pool[];
  close: () => void;
}

export function ReplenishResourceModal({
  pools,
  close,
}: ReplenishResourceModalProps) {
  const mutation = useReplenishResourceMutation();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<
    z.input<typeof replenishResourceSchema>,
    unknown,
    z.infer<typeof replenishResourceSchema>
  >({
    resolver: zodResolver(replenishResourceSchema),
    defaultValues: {
      resource_code: pools[0]?.code,
      lot_number: '',
      quantity_added: '',
      receiving_note: '',
    },
  });
  const [code, quantity] = useWatch({
    control,
    name: ['resource_code', 'quantity_added'],
  });
  const pool = pools.find((item) => item.code === code);

  return (
    <Overlay
      title="Replenish Stock"
      description="Log an incoming lot in the Stock Movement Ledger."
      close={close}
    >
      <form
        className="dialog-body form-stack"
        onSubmit={handleSubmit((values) =>
          mutation.mutate(values, { onSuccess: close })
        )}
      >
        <Field label="Material Pool *" error={errors.resource_code?.message}>
          <Controller
            control={control}
            name="resource_code"
            render={({ field, fieldState }) => (
              <SelectControl
                aria-label="Material Pool"
                aria-invalid={fieldState.invalid}
                options={pools.map((item) => ({
                  value: item.code,
                  label: item.name,
                }))}
                value={field.value ?? ''}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </Field>
        {pool && (
          <dl className="stock-balance form-grid">
            <div>
              <dt>Current Unreserved</dt>
              <dd>{amount(pool.unreserved_available, pool.unit)}</dd>
            </div>
            <div>
              <dt>New Unreserved After Receipt</dt>
              <dd className="text-success">
                {amount(
                  Number(pool.unreserved_available) +
                    Math.max(0, Number(quantity) || 0),
                  pool.unit
                )}
              </dd>
            </div>
          </dl>
        )}
        <div className="form-grid">
          <Field
            label={`Quantity to Add${pool ? ` (${pool.unit})` : ''}`}
            error={errors.quantity_added?.message}
          >
            <Input
              type="number"
              step="0.01"
              min="0.01"
              placeholder="500"
              {...register('quantity_added')}
            />
          </Field>
          <Field label="New Lot / Batch #" error={errors.lot_number?.message}>
            <Input placeholder="LOT-TI-26120B" {...register('lot_number')} />
          </Field>
        </div>
        <Field label="Receiving Note" error={errors.receiving_note?.message}>
          <Textarea rows={2} {...register('receiving_note')} />
        </Field>
        <FormError error={mutation.error} />
        <div className="modal-footer">
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            <PlusSquare size={17} />
            Add Stock
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
