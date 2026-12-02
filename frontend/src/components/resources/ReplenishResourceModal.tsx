'use client';

import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { PlusSquare } from 'lucide-react';
import type { Pool } from '@/lib/api/types';
import { useReplenishResource } from '@/lib/hooks/use-mes-mutations';
import { replenishResourceSchema } from '@/lib/schemas/mes-schemas';
import { Overlay } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Field, FormError } from '@/components/ui/forms';
import { amount } from '@/components/ui/mes';

export function ReplenishResourceModal({pools, close}: {pools: Pool[]; close: () => void}) {
  const mutation = useReplenishResource();
  const {register, handleSubmit, control, formState: {errors}} = useForm<z.input<typeof replenishResourceSchema>, unknown, z.output<typeof replenishResourceSchema>>({
    resolver: zodResolver(replenishResourceSchema),
    defaultValues: {resource_code: pools[0]?.code, lot_number: '', operator_id: ''},
  });
  const code = useWatch({control, name: 'resource_code'});
  const pool = pools.find(item => item.code === code);

  return <Overlay title="Replenish Stock" description="Add capacity and record the active batch for a resource pool." close={close}>
    <form className="dialog-body form-stack" onSubmit={handleSubmit(values => mutation.mutate(values, {onSuccess: close}))}>
      <Field label="Resource" error={errors.resource_code?.message} hint={pool && `${amount(pool.unreserved_available, pool.unit)} currently unreserved`}>
        <Controller control={control} name="resource_code" render={({field, fieldState}) =>
          <SelectControl aria-label="Resource" aria-invalid={fieldState.invalid}
            options={pools.map(item => ({value: item.code, label: item.name}))}
            value={field.value ?? ''} onValueChange={field.onChange} onBlur={field.onBlur} ref={field.ref} />} />
      </Field>
      <div className="form-grid">
        <Field label={`Quantity Added${pool ? ` (${pool.unit})` : ''}`} error={errors.quantity_added?.message}><Input type="number" step="0.01" min="0.01" placeholder="500" {...register('quantity_added')} /></Field>
        <Field label="Batch / Lot Number" error={errors.lot_number?.message}><Input placeholder="LOT-TI-26120B" {...register('lot_number')} /></Field>
      </div>
      <Field label="Operator ID *" error={errors.operator_id?.message}><Input placeholder="OP-INV-01" {...register('operator_id')} /></Field>
      <FormError error={mutation.error} />
      <div className="modal-footer"><Button variant="outline" onClick={close}>Cancel</Button>
        <Button type="submit" disabled={mutation.isPending}><PlusSquare size={17} />Replenish Stock</Button></div>
    </form>
  </Overlay>;
}
