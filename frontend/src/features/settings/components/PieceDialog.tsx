import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Field } from '@/components/ui/forms';
import { Input } from '@/components/ui/input';
import type { ImplantPiece } from '@/services/settings/interface';
import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { savePiece } from '@/services/settings/settingsApi';
import { cn } from '@/lib/utils';
import { selectClass } from './SettingsControls';
import {
  SettingsDialog,
  DialogFooter,
  dialogFormClass,
} from './SettingsDialog';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter an implant piece name').max(100),
  status: z.enum(['active', 'inactive']),
});
interface PieceDialogProps {
  item?: ImplantPiece;
  close: () => void;
  saved: (code: string) => void;
}
export function PieceDialog({ item, close, saved }: PieceDialogProps) {
  const mutation = useSettingsMutation(savePiece);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: item?.name ?? '',
      status: item?.is_active === false ? 'inactive' : 'active',
    },
  });
  return (
    <SettingsDialog
      title={item ? 'Edit Implant Piece' : 'Add Implant Piece'}
      close={close}
    >
      <form
        className={dialogFormClass}
        onSubmit={handleSubmit(({ name, status }) =>
          mutation.mutate(
            {
              key: item?.code,
              values: { name, is_active: status === 'active' },
            },
            { onSuccess: (result) => saved(result.code) }
          )
        )}
      >
        <Field label="Implant Piece Name *" error={errors.name?.message}>
          <Input
            autoFocus
            placeholder="e.g. Titanium Zygomatic Implant"
            {...register('name')}
          />
        </Field>
        <Field label="Status *">
          <select
            className={cn(selectClass, 'h-[38px] bg-white')}
            {...register('status')}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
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
