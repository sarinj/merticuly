'use client';

import { DayPicker } from 'react-day-picker';
import { cn } from '@/lib/utils';
import 'react-day-picker/style.css';

export function Calendar({
  className,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      data-slot="calendar"
      className={cn('ui-calendar', className)}
      showOutsideDays={showOutsideDays}
      {...props}
    />
  );
}
