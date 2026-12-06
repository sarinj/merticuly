import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { DashboardOverview } from '@/components/dashboard/DashboardOverview';
import { makeQueryClient } from '@/lib/api/query-client';
import { queryDashboard } from '@/lib/api/server-queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await queryDashboard(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <DashboardOverview />
    </HydrationBoundary>
  );
}
