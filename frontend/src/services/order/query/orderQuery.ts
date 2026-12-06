import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { ApiGet, Filters } from '../../shared/interface';
import { getOrderDetail, getOrders } from '../orderApi';

export const orderQueryKeys = {
  all: ['orders'] as const,
  list: (filters: Filters) => [...orderQueryKeys.all, 'list', filters] as const,
  detail: (code: string) => [...orderQueryKeys.all, 'detail', code] as const,
};

export const ordersQuery = (get: ApiGet, filters: Filters) =>
  queryOptions({
    queryKey: orderQueryKeys.list(filters),
    queryFn: ({ signal }) => getOrders(get, filters, signal),
    placeholderData: keepPreviousData,
  });

export const orderDetailQuery = (get: ApiGet, code: string) =>
  queryOptions({
    queryKey: orderQueryKeys.detail(code),
    queryFn: ({ signal }) => getOrderDetail(get, code, signal),
  });
