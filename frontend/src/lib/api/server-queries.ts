import type { QueryClient } from '@tanstack/react-query';
import { mesKeys } from './query-keys';
import { serverFetch } from './server-fetch';
import type {
  Analytics,
  Dashboard,
  OrdersPage,
  Page,
  Pipeline,
  StockMovement,
} from './types';

export function queryDashboard(client: QueryClient) {
  return client.query({
    queryKey: mesKeys.dashboard(),
    queryFn: () => serverFetch<Dashboard>('dashboard/summary/'),
  });
}

export function queryOrders(client: QueryClient, search: string) {
  const path = search
    ? `orders/?${new URLSearchParams({ search })}`
    : 'orders/';
  return client.query({
    queryKey: mesKeys.orders(search ? { search } : undefined),
    queryFn: () => serverFetch<OrdersPage>(path),
  });
}

export function queryPipeline(client: QueryClient) {
  return client.query({
    queryKey: mesKeys.pipeline(),
    queryFn: () => serverFetch<Pipeline>('pipeline/'),
  });
}

export function queryResources(client: QueryClient) {
  return Promise.all([
    client.query({
      queryKey: mesKeys.resourceAnalytics(),
      queryFn: () => serverFetch<Analytics>('resources/analytics/'),
    }),
    client.query({
      queryKey: mesKeys.resourceLedger(),
      queryFn: () => serverFetch<Page<StockMovement>>('resources/movements/'),
    }),
  ]);
}
