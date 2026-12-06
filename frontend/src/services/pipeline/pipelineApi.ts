import type { ApiGet } from '../shared/interface';
import type { Pipeline } from './interface';

export const getPipeline = (get: ApiGet, signal: AbortSignal) =>
  get<Pipeline>('pipeline/', { signal });
