import type { QueryClient } from '@tanstack/react-query';
import { serverFetch } from '../../shared/serverFetch';
import { dashboardQuery } from './dashboardQuery';

export function queryDashboard(client: QueryClient) {
  return client.query(dashboardQuery(serverFetch));
}
