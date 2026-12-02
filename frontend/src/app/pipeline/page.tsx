import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { ProductionPipeline } from '@/components/pipeline/ProductionPipeline';
import { makeQueryClient } from '@/lib/api/query-client';
import { mesKeys } from '@/lib/api/query-keys';
import { serverFetch } from '@/lib/api/server-fetch';
import type { Pipeline } from '@/lib/api/types';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const client = makeQueryClient();
  await client.prefetchQuery({queryKey: mesKeys.pipeline(), queryFn: () => serverFetch<Pipeline>('pipeline/')});
  return <HydrationBoundary state={dehydrate(client)}><ProductionPipeline /></HydrationBoundary>;
}
