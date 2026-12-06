import type { QueryClient } from '@tanstack/react-query';
import { serverFetch } from '../../shared/serverFetch';
import { pipelineQuery } from './pipelineQuery';

export function queryPipeline(client: QueryClient) {
  return client.query(pipelineQuery(serverFetch));
}
