import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ResourceAnalytics } from './components/ResourceAnalytics';
import { makeQueryClient } from '@/services/shared/queryClient';
import { queryResources } from '@/services/resource/query/resourceServerQuery';

export async function ResourcesPage() {
  const client = makeQueryClient();
  await queryResources(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <ResourceAnalytics />
    </HydrationBoundary>
  );
}
