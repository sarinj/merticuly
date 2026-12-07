import 'server-only';
import type { RequestOptions } from './interface';

export async function serverFetch<T>(
  path: string,
  { params, signal }: RequestOptions = {}
): Promise<T> {
  const base = process.env.INTERNAL_API_URL ?? 'http://localhost:8000/api/v1/';
  const url = new URL(`${base.replace(/\/$/, '')}/${path}`);
  for (const [key, value] of Object.entries(params ?? {})) {
    url.searchParams.set(key, String(value));
  }
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch(url, {
    cache: 'no-store',
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) throw new Error(`Meticuly API returned ${response.status}`);
  return response.json();
}
