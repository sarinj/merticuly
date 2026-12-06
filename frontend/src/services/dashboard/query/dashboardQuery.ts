import { queryOptions } from '@tanstack/react-query';
import type { ApiGet } from '../../shared/interface';
import { getDashboard } from '../dashboardApi';

export const dashboardQueryKeys = {
  all: ['dashboard'] as const,
};

export const dashboardQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: dashboardQueryKeys.all,
    queryFn: ({ signal }) => getDashboard(get, signal),
  });
