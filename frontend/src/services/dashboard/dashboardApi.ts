import type { ApiGet } from '../shared/interface';
import type { Dashboard } from './interface';

export const getDashboard = (get: ApiGet, signal: AbortSignal) =>
  get<Dashboard>('dashboard/summary/', { signal });
