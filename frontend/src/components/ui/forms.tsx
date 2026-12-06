'use client';

import { useId } from 'react';
import { ApiError } from '@/services/shared/axiosClient';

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
    <div role="alert" className="notice danger">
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
    <div className="field">
      <label aria-describedby={error || hint ? description : undefined}>
        <span>{label}</span>
        {children}
      </label>
      {error ? (
        <small id={description} role="alert" className="text-danger">
          {error}
        </small>
      ) : (
        hint && <small id={description}>{hint}</small>
      )}
    </div>
  );
}
