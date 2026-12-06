import { Overlay } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/forms';
import { SettingsIcon } from './SettingsIcon';

interface SettingsDialogProps {
  title: string;
  close: () => void;
  children: React.ReactNode;
  destructive?: boolean;
}
export function SettingsDialog({
  title,
  close,
  children,
  destructive,
}: SettingsDialogProps) {
  return (
    <Overlay
      title={
        destructive ? (
          <span className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-red-soft">
              <SettingsIcon name="warning" />
            </span>
            {title}
          </span>
        ) : (
          title
        )
      }
      className="w-[min(448px,calc(100vw-24px))] [&_.dialog-heading]:flex [&_.dialog-heading]:min-h-[69px] [&_.dialog-heading]:items-center [&_.dialog-heading_h2]:font-semibold [&_.dialog-heading_h2]:tracking-[-0.2px]"
      closeIcon={<SettingsIcon name="close" />}
      close={close}
    >
      {children}
    </Overlay>
  );
}

interface DialogFooterProps {
  close: () => void;
  error: Error | null;
  pending: boolean;
  destructive?: boolean;
}
export function DialogFooter({
  close,
  error,
  pending,
  destructive,
}: DialogFooterProps) {
  return (
    <>
      <FormError error={error} />
      <div className="flex justify-end gap-2 border-t border-line pt-2 [&_button]:min-h-[34px] [&_button]:text-xs">
        <Button variant="outline" disabled={pending} onClick={close}>
          Cancel
        </Button>
        {destructive ? (
          <Button
            type="submit"
            variant="outline"
            className="border-rose-300 bg-red-soft text-danger"
            disabled={pending}
          >
            <SettingsIcon name="confirm-delete" />
            Confirm Delete
          </Button>
        ) : (
          <Button type="submit" disabled={pending}>
            Save
          </Button>
        )}
      </div>
    </>
  );
}
export const dialogFormClass =
  'grid gap-4 p-6 [&_.field_label]:leading-4 [&_.field_label]:tracking-[0.2px] [&_.field_input]:h-[38px] [&_.field_input]:!px-4 [&_.field_input:not([type=number])]:!font-sans [&_.field_input:not([type=number])]:!font-normal';

export const dialogSelectClass = 'h-[38px] px-4 text-sm font-normal';
