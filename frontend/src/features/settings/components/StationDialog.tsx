import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import type { Step } from '@/services/shared/interface';
import type { Station } from '@/services/settings/interface';
import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { saveStation } from '@/services/settings/settingsApi';
import {
  SettingsDialog,
  DialogFooter,
  dialogFormClass,
  dialogSelectClass,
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
    control,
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
          <Controller
            control={control}
            name="step_sequence"
            render={({ field }) => (
              <SelectControl
                aria-label="Assigned Step"
                className={dialogSelectClass}
                options={steps.map((step) => ({
                  value: String(step.sequence_number),
                  label: `Step ${step.sequence_number} · ${step.code === 'post-process' ? 'Post-Processing' : step.name}`,
                  disabled:
                    !!item?.assignment &&
                    step.sequence_number !== item.step_sequence,
                }))}
                value={String(field.value)}
                onValueChange={(value) => field.onChange(Number(value))}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
        </Field>
        <Field label="Availability *">
          <Controller
            control={control}
            name="availability"
            render={({ field }) => (
              <SelectControl
                aria-label="Availability"
                className={dialogSelectClass}
                options={[
                  {
                    value: 'available',
                    label: item?.assignment
                      ? item.assignment.held
                        ? 'Occupied'
                        : 'In Use'
                      : 'Available',
                  },
                  {
                    value: 'maintenance',
                    label: 'Maintenance',
                    disabled: !!item?.assignment,
                  },
                ]}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
              />
            )}
          />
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
