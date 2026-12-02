import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { DashboardOverview } from '@/components/dashboard/DashboardOverview';
import { makeQueryClient } from '@/lib/api/query-client';
import { mesKeys } from '@/lib/api/query-keys';
import { serverFetch } from '@/lib/api/server-fetch';
import type { Dashboard } from '@/lib/api/types';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await client.prefetchQuery({queryKey: mesKeys.dashboard(), queryFn: () => serverFetch<Dashboard>('dashboard/summary/')});
  return <HydrationBoundary state={dehydrate(client)}><DashboardOverview /></HydrationBoundary>;
}
