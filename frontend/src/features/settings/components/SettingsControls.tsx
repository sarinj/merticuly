import { Button } from '@/components/ui/button';
import { SettingsIcon } from './SettingsIcon';

export const panelClass =
  'min-w-0 overflow-hidden rounded-lg border border-line bg-white';

interface RowActionsProps {
  name: string;
  edit: () => void;
  remove: () => void;
  occupied?: boolean;
}
export function RowActions({ name, edit, remove, occupied }: RowActionsProps) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button
        size="small"
        variant="outline"
        aria-label={`Edit ${name}`}
        onClick={edit}
      >
        Edit
      </Button>
      <Button
        size="small"
        variant="outline"
        className="size-7 p-0"
        aria-label={`Delete ${name}`}
        disabled={occupied}
        onClick={remove}
      >
        <SettingsIcon name="delete" />
      </Button>
    </div>
  );
}
