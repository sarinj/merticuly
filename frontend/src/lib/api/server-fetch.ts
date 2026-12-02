import 'server-only';

export async function serverFetch<T>(path: string): Promise<T> {
  const base = process.env.INTERNAL_API_URL ?? 'http://localhost:8000/api/v1/';
  const response = await fetch(`${base.replace(/\/$/, '')}/${path}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`MES API returned ${response.status}`);
  return response.json();
}
