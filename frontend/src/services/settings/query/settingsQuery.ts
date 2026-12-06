import { queryOptions } from '@tanstack/react-query';
import type { ApiGet } from '@/services/shared/interface';
import type { Configuration } from '../interface';

export const settingsQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: ['settings'],
    queryFn: ({ signal }) => get<Configuration>('settings/', { signal }),
  });
