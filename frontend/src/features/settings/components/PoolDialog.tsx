import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { quantity } from '@/features/resources/components/quantitySchema';
import type { MaterialPool } from '@/services/settings/interface';
import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { savePool } from '@/services/settings/settingsApi';
import { inputQuantity } from './RecipeSummary';
import { selectClass } from './SettingsControls';
import {
  SettingsDialog,
  DialogFooter,
  dialogFormClass,
} from './SettingsDialog';

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter a material pool name').max(80),
    unit: z.enum(['g', 'units']),
    low_stock_threshold: quantity,
  })
  .refine(
    (values) =>
      values.unit === 'g' || Number.isInteger(values.low_stock_threshold),
    { path: ['low_stock_threshold'], message: 'Enter a whole number of units' }
  );
interface PoolDialogProps {
  item?: MaterialPool;
  close: () => void;
}
export function PoolDialog({ item, close }: PoolDialogProps) {
  const mutation = useSettingsMutation(savePool);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: item?.name ?? '',
      unit: item?.unit ?? 'g',
      low_stock_threshold: item
        ? inputQuantity(item.low_stock_threshold, item.unit)
        : '60.0',
    },
  });
  return (
    <SettingsDialog
      title={item ? 'Edit Material Pool' : 'Add Material Pool'}
      close={close}
    >
      <form
        className={dialogFormClass}
        onSubmit={handleSubmit((values) =>
          mutation.mutate({ key: item?.code, values }, { onSuccess: close })
        )}
      >
        <Field label="Material Pool Name *" error={errors.name?.message}>
          <Input
            autoFocus
            placeholder="e.g. CoCr Alloy Powder"
            {...register('name')}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Unit of Measure *">
            <select
              className={cn(selectClass, 'h-[38px] bg-white')}
              {...register('unit')}
            >
              <option value="g">grams (g)</option>
              <option value="units">units</option>
            </select>
          </Field>
          <Field
            label="Low Stock Threshold *"
            error={errors.low_stock_threshold?.message}
          >
            <Input
              type="number"
              step="0.01"
              min="0"
              {...register('low_stock_threshold')}
            />
          </Field>
        </div>
        <DialogFooter
          close={close}
          error={mutation.error}
          pending={mutation.isPending}
        />
      </form>
    </SettingsDialog>
  );
}
