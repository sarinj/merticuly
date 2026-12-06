'use client';

import { useRef, useState } from 'react';
import { format, formatISO, parseISO } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { cn } from '@/lib/utils';

interface DatePickerProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  label: string;
  invalid?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

export function DatePicker({
  value,
  onChange,
  onBlur,
  label,
  invalid,
  ref,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const selected = value ? parseISO(value) : undefined;
  const display = selected ? format(selected, 'dd/MM/yyyy') : 'Select a date';

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            'justify-between w-full px-3 text-[13px] font-medium whitespace-normal',
            "[&>span]:font-mono [&[data-empty='true']]:text-muted [&>svg]:text-muted",
            "[&[aria-invalid='true']]:border-danger"
          )}
          aria-label={`${label}: ${display}`}
          aria-invalid={invalid}
          data-empty={!selected}
          onBlur={onBlur}
          ref={ref}
        >
          <span>{display}</span>
          <CalendarDays size={16} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={content}
        align="start"
        className="w-[var(--radix-popover-trigger-width)]"
        aria-label={label}
        onOpenAutoFocus={(event) => {
          const day = content.current?.querySelector<HTMLButtonElement>(
            '.rdp-day_button[tabindex="0"]'
          );
          if (day) {
            event.preventDefault();
            day.focus();
          }
        }}
      >
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={selected}
          onSelect={(date) => {
            onChange(formatISO(date, { representation: 'date' }));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
