import { useSettingsMutation } from '@/services/settings/query/useSettingsMutation';
import { deleteSetting } from '@/services/settings/settingsApi';
import {
  SettingsDialog,
  DialogFooter,
  dialogFormClass,
} from './SettingsDialog';

const descriptions = {
  pieces: [
    'Implant Piece',
    'This permanently removes the implant piece and its 5-step material recipe from Settings. Existing in-flight manufacturing orders will keep their recorded recipe snapshot.',
  ],
  stations: ['Station', 'Remove this station from its assigned step?'],
  pools: [
    'Material Pool',
    'Remove this material pool? Pools used by stock, recipes, or order history must remain available.',
  ],
} as const;
interface DeleteDialogProps {
  collection: keyof typeof descriptions;
  recordKey: string | number;
  name: string;
  close: () => void;
}
export function DeleteDialog({
  collection,
  recordKey,
  name,
  close,
}: DeleteDialogProps) {
  const mutation = useSettingsMutation(deleteSetting);
  const [label, description] = descriptions[collection];
  return (
    <SettingsDialog title={`Delete ${label}?`} destructive close={close}>
      <form
        className={dialogFormClass}
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate({ collection, key: recordKey }, { onSuccess: close });
        }}
      >
        <div className="rounded-md border border-line bg-surface px-4 py-2">
          <small className="text-muted">{label}</small>
          <p className="font-semibold">{name}</p>
        </div>
        <p className="text-sm text-muted">{description}</p>
        <DialogFooter
          destructive
          close={close}
          error={mutation.error}
          pending={mutation.isPending}
        />
      </form>
    </SettingsDialog>
  );
}
