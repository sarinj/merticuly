import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ProductionPipeline } from '@/components/pipeline/ProductionPipeline';
import { makeQueryClient } from '@/lib/api/query-client';
import { queryPipeline } from '@/lib/api/server-queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await queryPipeline(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <ProductionPipeline />
    </HydrationBoundary>
  );
}
