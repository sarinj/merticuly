import type { Filters } from './types';

export const mesKeys = {
  all: ['mes'] as const,
  operators: () => [...mesKeys.all, 'operators'] as const,
  dashboard: () => [...mesKeys.all, 'dashboard'] as const,
  pipeline: () => [...mesKeys.all, 'pipeline'] as const,
  orders: (filters: Filters = {}) =>
    [...mesKeys.all, 'orders', filters] as const,
  orderDetail: (orderCode: string) =>
    [...mesKeys.all, 'order', orderCode] as const,
  resourceAnalytics: () => [...mesKeys.all, 'resources', 'analytics'] as const,
  resourceLedger: (filters: Filters = {}) =>
    [...mesKeys.all, 'resources', 'ledger', filters] as const,
};
