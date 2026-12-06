import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { DashboardOverview } from './components/DashboardOverview';
import { makeQueryClient } from '@/services/shared/queryClient';
import { queryDashboard } from '@/services/dashboard/query/dashboardServerQuery';

export async function DashboardPage() {
  const client = makeQueryClient();
  await queryDashboard(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <DashboardOverview />
    </HydrationBoundary>
  );
}
