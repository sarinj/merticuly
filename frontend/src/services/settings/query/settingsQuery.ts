import { queryOptions } from '@tanstack/react-query';
import type { ApiGet } from '@/services/shared/interface';
import { getSettings } from '../settingsApi';

export const settingsQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: ['settings'],
    queryFn: ({ signal }) => getSettings(get, signal),
  });
