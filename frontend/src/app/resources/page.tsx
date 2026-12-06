import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ResourceAnalytics } from '@/components/resources/ResourceAnalytics';
import { makeQueryClient } from '@/lib/api/query-client';
import { queryResources } from '@/lib/api/server-queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await queryResources(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <ResourceAnalytics />
    </HydrationBoundary>
  );
}
