import type { ApiGet } from '../shared/interface';
import type { OperatorDirectory } from './interface';

export const getOperatorDirectory = (get: ApiGet, signal: AbortSignal) =>
  get<OperatorDirectory>('operators/', { signal });
