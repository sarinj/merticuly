import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { ApiGet, Filters } from '../../shared/interface';
import { getResourceAnalytics, getResourceLedger } from '../resourceApi';

export const resourceQueryKeys = {
  all: ['resources'] as const,
  analytics: () => [...resourceQueryKeys.all, 'analytics'] as const,
  ledger: (filters: Filters) =>
    [...resourceQueryKeys.all, 'ledger', filters] as const,
};

export const resourceAnalyticsQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: resourceQueryKeys.analytics(),
    queryFn: ({ signal }) => getResourceAnalytics(get, signal),
  });

export const resourceLedgerQuery = (get: ApiGet, filters: Filters) =>
  queryOptions({
    queryKey: resourceQueryKeys.ledger(filters),
    queryFn: ({ signal }) => getResourceLedger(get, filters, signal),
    placeholderData: keepPreviousData,
  });
