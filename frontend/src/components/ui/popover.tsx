'use client';

import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  className,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        sideOffset={6}
        className={cn(
          'z-[30] max-w-[var(--radix-popover-content-available-width)]',
          'max-h-[var(--radix-popover-content-available-height)] overflow-auto p-3 border border-line',
          'rounded-lg bg-white text-ink [box-shadow:0_8px_20px_rgb(15_23_42_/_12%)]',
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
