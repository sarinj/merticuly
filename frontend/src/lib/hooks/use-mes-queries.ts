'use client';

import {
  keepPreviousData,
  useQuery,
  type QueryKey,
} from '@tanstack/react-query';
import { axiosClient } from '@/lib/api/axios-client';
import { mesKeys } from '@/lib/api/query-keys';
import type {
  Analytics,
  Dashboard,
  Filters,
  OperatorDirectory,
  StockMovement,
  OrderDetail,
  OrdersPage,
  Page,
  Pipeline,
} from '@/lib/api/types';

function useMesQuery<T>(key: QueryKey, path: string, params?: Filters) {
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      (await axiosClient.get<T>(path, { params, signal })).data,
    placeholderData: params ? keepPreviousData : undefined,
  });
}

export const useOperatorDirectory = () =>
  useMesQuery<OperatorDirectory>(mesKeys.operators(), 'operators/');
export const useDashboard = () =>
  useMesQuery<Dashboard>(mesKeys.dashboard(), 'dashboard/summary/');
export const usePipeline = () =>
  useMesQuery<Pipeline>(mesKeys.pipeline(), 'pipeline/');
export const useOrders = (filters: Filters) =>
  useMesQuery<OrdersPage>(mesKeys.orders(filters), 'orders/', filters);
export const useOrderDetail = (code: string) =>
  useMesQuery<OrderDetail>(mesKeys.orderDetail(code), `orders/${code}/`);
export const useResourceAnalytics = () =>
  useMesQuery<Analytics>(mesKeys.resourceAnalytics(), 'resources/analytics/');
export const useResourceLedger = (filters: Filters) =>
  useMesQuery<Page<StockMovement>>(
    mesKeys.resourceLedger(filters),
    'resources/movements/',
    filters
  );
