'use client';

import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Select = SelectPrimitive.Root;
export const SelectValue = SelectPrimitive.Value;

export function SelectTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        'select-trigger flex w-full items-center justify-between gap-2 py-[7px] px-3 min-w-[0] min-h-9 border',
        'border-line rounded-md bg-white text-ink text-[13px] font-medium text-left',
        '[&>span]:overflow-hidden [&>span]:text-ellipsis [&>span]:whitespace-nowrap [&>svg]:shrink-0',
        "[&>svg]:text-muted [&[data-placeholder]]:text-muted [&[aria-invalid='true']]:border-danger",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown size={15} aria-hidden="true" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        sideOffset={4}
        position="popper"
        className={cn(
          'z-[30] min-w-[var(--radix-select-trigger-width)]',
          'max-w-[min(320px,_var(--radix-select-content-available-width))]',
          'max-h-[var(--radix-select-content-available-height)] overflow-hidden border border-line rounded-lg',
          'bg-white text-ink [box-shadow:0_8px_20px_rgb(15_23_42_/_12%)]',
          className
        )}
        {...props}
      >
        <SelectPrimitive.ScrollUpButton className="grid place-items-center p-[3px]">
          <ChevronUp size={15} />
        </SelectPrimitive.ScrollUpButton>
        <SelectPrimitive.Viewport className="p-1">
          {children}
        </SelectPrimitive.Viewport>
        <SelectPrimitive.ScrollDownButton className="grid place-items-center p-[3px]">
          <ChevronDown size={15} />
        </SelectPrimitive.ScrollDownButton>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'flex items-center justify-between gap-2 min-h-8 py-1.5 px-2 rounded-[5px] text-[13px] [outline:none]',
        'cursor-default',
        '[&[data-highlighted]]:bg-blue-soft [&[data-highlighted]]:text-[#0c4a6e]',
        '[&[data-disabled]]:text-muted [&[data-disabled]]:opacity-[0.55] [&>span:last-child]:shrink-0',
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator>
        <Check size={15} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

interface SelectControlProps extends Pick<
  React.ComponentProps<typeof SelectTrigger>,
  | 'id'
  | 'aria-label'
  | 'aria-invalid'
  | 'aria-describedby'
  | 'onBlur'
  | 'ref'
  | 'className'
> {
  options: readonly { value: string; label: string; disabled?: boolean }[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function SelectControl({
  options,
  value,
  onValueChange,
  placeholder,
  disabled,
  ...props
}: SelectControlProps) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger {...props}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            value={option.value}
            key={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
