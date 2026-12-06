import { queryOptions } from '@tanstack/react-query';
import type { ApiGet } from '../../shared/interface';
import { getPipeline } from '../pipelineApi';

export const pipelineQueryKeys = {
  all: ['pipeline'] as const,
};

export const pipelineQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: pipelineQueryKeys.all,
    queryFn: ({ signal }) => getPipeline(get, signal),
  });
