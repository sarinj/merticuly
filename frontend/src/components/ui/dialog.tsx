'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const drawerClasses = cn(
  'inset-y-0 right-0 w-[min(576px,_100vw)] border-l border-line',
  '[&_.dialog-heading]:border-b-0 [&_.dialog-heading]:pb-4 [&_.dialog-heading_p]:mt-1',
  '[&_.dialog-heading_p]:text-sm/6 [&_.dialog-heading_p]:font-[650] [&_.dialog-heading_p]:text-ink',
  '[&_.dialog-heading_p_.font-mono]:align-top'
);

const modalClasses = cn(
  'left-1/2 top-1/2 w-[min(500px,_calc(100vw_-_24px))] max-h-[calc(100dvh_-_24px)]',
  '[transform:translate(-50%,_-50%)] rounded-xl border border-line'
);

interface OverlayProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  close: () => void;
  drawer?: boolean;
  wide?: boolean;
  className?: string;
  closeIcon?: React.ReactNode;
  children: React.ReactNode;
}

export function Overlay({
  title,
  description,
  close,
  drawer,
  wide,
  className,
  closeIcon,
  children,
}: OverlayProps) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[20] bg-[rgb(15_23_42_/_39%)]" />
        <Dialog.Content
          className={cn(
            'fixed z-[21] overflow-auto bg-white shadow-[0_18px_32px_rgb(15_23_42_/_16%)]',
            drawer ? drawerClasses : modalClasses,
            !drawer &&
              wide &&
              'w-[min(672px,_calc(100vw_-_24px))] mobile:[&_.form-grid]:grid-cols-1',
            className
          )}
        >
          <div
            className={cn(
              'dialog-heading relative [padding:16px_68px_16px_24px] border-b border-line',
              '[&_h2]:text-[20px] [&_h2]:leading-7 [&_h2]:font-[650] [&_p]:text-[12px] [&_p]:mt-0.5',
              '[&_.icon-button]:absolute [&_.icon-button]:top-4 [&_.icon-button]:right-6 mobile:pl-4',
              'mobile:[&_.icon-button]:right-4'
            )}
          >
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description
              className={cn(description ? 'text-muted' : 'sr-only')}
            >
              {description ??
                (typeof title === 'string' ? title : 'Dialog details')}
            </Dialog.Description>
            <Dialog.Close
              className="icon-button grid place-items-center w-9 h-9 rounded-md border border-line text-muted bg-white hover:bg-surface"
              aria-label="Close"
            >
              {closeIcon ?? <X size={17} />}
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
