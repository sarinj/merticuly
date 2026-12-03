import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ResourceAnalytics } from '@/components/resources/ResourceAnalytics';
import { makeQueryClient } from '@/lib/api/query-client';
import { mesKeys } from '@/lib/api/query-keys';
import { serverFetch } from '@/lib/api/server-fetch';
import type { Analytics, StockMovement, Page as LedgerPage } from '@/lib/api/types';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await Promise.all([
    client.prefetchQuery({queryKey: mesKeys.resourceAnalytics(), queryFn: () => serverFetch<Analytics>('resources/analytics/')}),
    client.prefetchQuery({queryKey: mesKeys.resourceLedger(), queryFn: () => serverFetch<LedgerPage<StockMovement>>('resources/movements/')}),
  ]);
  return <HydrationBoundary state={dehydrate(client)}><ResourceAnalytics /></HydrationBoundary>;
}
