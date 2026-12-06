'use client';

import { useId } from 'react';
import { ApiError } from '@/services/shared/axiosClient';
import { cn } from '@/lib/utils';

function messages(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return [path ? `${path}: ${value}` : value];
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return value.flatMap((item) => messages(item, path));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      messages(
        item,
        [path, key === 'non_field_errors' ? '' : key].filter(Boolean).join('.')
      )
    );
  }
  return [];
}

interface FormErrorProps {
  error: Error | null;
}

export function FormError({ error }: FormErrorProps) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2 rounded-md py-[9px] px-2.5 text-[12px]',
        "[&[role='alert']]:block [&_svg]:shrink-0 [&.danger]:bg-red-soft [&.danger]:text-danger",
        '[&.warning]:bg-amber-soft [&.warning]:text-warning',
        'danger'
      )}
    >
      <strong>{error.message}</strong>
      {error instanceof ApiError &&
        messages(error.fields).map((message, index) => (
          <div key={index}>{message}</div>
        ))}
    </div>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}

export function Field({ label, error, hint, children }: FieldProps) {
  const description = useId();
  return (
    <div
      className={cn(
        'field',
        '[&_label]:grid [&_label]:gap-1 [&_label]:text-[12px] [&_label]:font-semibold',
        '[&_label>span:empty]:hidden [&_.ui-input]:py-[7px] [&_.ui-input]:px-3 [&_.ui-input]:min-h-9',
        '[&_.ui-input]:border [&_.ui-input]:border-line [&_.ui-input]:rounded-md [&_.ui-input]:bg-white',
        '[&_.ui-input]:w-full [&_.ui-input]:text-[13px] [&_.ui-input]:min-w-[0] [&_.ui-input]:font-medium',
        '[&_.ui-input]:font-mono [&_.ui-textarea]:py-[7px] [&_.ui-textarea]:px-3 [&_.ui-textarea]:min-h-9',
        '[&_.ui-textarea]:border [&_.ui-textarea]:border-line [&_.ui-textarea]:rounded-md',
        '[&_.ui-textarea]:bg-white [&_.ui-textarea]:w-full [&_.ui-textarea]:text-[13px]',
        '[&_.ui-textarea]:min-w-[0] [&_.ui-textarea]:font-medium [&_.ui-textarea]:font-mono [&_small]:block',
        '[&_small]:mt-1 [&_small]:text-muted'
      )}
    >
      <label aria-describedby={error || hint ? description : undefined}>
        <span>{label}</span>
        {children}
      </label>
      {error ? (
        <small id={description} role="alert" className="!text-danger">
          {error}
        </small>
      ) : (
        hint && <small id={description}>{hint}</small>
      )}
    </div>
  );
}
