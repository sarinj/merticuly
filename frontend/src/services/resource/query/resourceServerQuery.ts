import type { QueryClient } from '@tanstack/react-query';
import { serverFetch } from '../../shared/serverFetch';
import { resourceAnalyticsQuery, resourceLedgerQuery } from './resourceQuery';

export function queryResources(client: QueryClient) {
  return Promise.all([
    client.query(resourceAnalyticsQuery(serverFetch)),
    client.query(resourceLedgerQuery(serverFetch, {})),
  ]);
}
