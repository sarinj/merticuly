import type { QueryClient } from '@tanstack/react-query';
import { serverFetch } from '../../shared/serverFetch';
import { ordersQuery } from './orderQuery';

export function queryOrders(client: QueryClient, search: string) {
  return client.query(ordersQuery(serverFetch, search ? { search } : {}));
}
