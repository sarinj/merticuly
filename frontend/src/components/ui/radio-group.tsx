'use client';

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { cn } from '@/lib/utils';

export function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={className}
      {...props}
    />
  );
}

export function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        'inline-grid place-items-center flex-none w-[17px] h-[17px] border border-[#94a3b8] bg-white',
        'rounded-[50%]',
        "[&[data-state='checked']]:text-white [&[data-state='checked']]:bg-primary",
        "[&[data-state='checked']]:border-primary",
        className
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="w-1.5 h-1.5 rounded-[inherit] bg-white" />
    </RadioGroupPrimitive.Item>
  );
}
