import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import type { Step } from '@/services/shared/interface';
import type { Station } from '@/services/settings/interface';
import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { saveStation } from '@/services/settings/settingsApi';
import { cn } from '@/lib/utils';
import { selectClass } from './SettingsControls';
import {
  SettingsDialog,
  DialogFooter,
  dialogFormClass,
} from './SettingsDialog';

const schema = z.object({
  code: z.string().trim().min(1, 'Enter a station ID').max(40),
  step_sequence: z.number().int().min(1).max(5),
  availability: z.enum(['available', 'maintenance']),
});
interface StationDialogProps {
  item?: Station;
  steps: Step[];
  close: () => void;
}
export function StationDialog({ item, steps, close }: StationDialogProps) {
  const mutation = useSettingsMutation(saveStation);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: item?.code ?? '',
      step_sequence: item?.step_sequence ?? 2,
      availability: item?.is_down ? 'maintenance' : 'available',
    },
  });
  return (
    <SettingsDialog title={item ? 'Edit Station' : 'Add Station'} close={close}>
      <form
        className={dialogFormClass}
        onSubmit={handleSubmit(({ code, step_sequence, availability }) =>
          mutation.mutate(
            {
              key: item?.id,
              values: {
                code,
                step_sequence,
                is_down: availability === 'maintenance',
              },
            },
            { onSuccess: close }
          )
        )}
      >
        <Field label="Station ID *" error={errors.code?.message}>
          <Input
            autoFocus
            readOnly={!!item?.assignment}
            placeholder="e.g. EOS M290 #03"
            {...register('code')}
          />
        </Field>
        <Field label="Assigned Step *">
          <select
            className={cn(selectClass, 'h-[38px] bg-white')}
            {...register('step_sequence', { valueAsNumber: true })}
          >
            {steps.map((s) => (
              <option
                key={s.sequence_number}
                value={s.sequence_number}
                disabled={
                  !!item?.assignment && s.sequence_number !== item.step_sequence
                }
              >
                Step {s.sequence_number} ·{' '}
                {s.code === 'post-process' ? 'Post-Processing' : s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Availability *">
          <select
            className={cn(selectClass, 'h-[38px] bg-white')}
            {...register('availability')}
          >
            <option value="available">
              {item?.assignment
                ? item.assignment.held
                  ? 'Occupied'
                  : 'In Use'
                : 'Available'}
            </option>
            <option value="maintenance" disabled={!!item?.assignment}>
              Maintenance
            </option>
          </select>
        </Field>
        <DialogFooter
          close={close}
          error={mutation.error}
          pending={mutation.isPending}
        />
      </form>
    </SettingsDialog>
  );
}
