'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

interface OverlayProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  close: () => void;
  drawer?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}

export function Overlay({
  title,
  description,
  close,
  drawer,
  wide,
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
        <Dialog.Overlay className="dialog-scrim" />
        <Dialog.Content
          className={
            drawer
              ? 'dialog-drawer'
              : `dialog-modal ${wide ? 'dialog-wide' : ''}`
          }
        >
          <div className="dialog-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description className={description ? 'muted' : 'sr-only'}>
              {description ?? 'Manufacturing order details'}
            </Dialog.Description>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={17} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
