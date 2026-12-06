import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ProductionPipeline } from './components/ProductionPipeline';
import { makeQueryClient } from '@/services/shared/queryClient';
import { queryPipeline } from '@/services/pipeline/query/pipelineServerQuery';

export async function PipelinePage() {
  const client = makeQueryClient();
  await queryPipeline(client);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <ProductionPipeline />
    </HydrationBoundary>
  );
}
