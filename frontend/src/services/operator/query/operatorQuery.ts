import { queryOptions } from '@tanstack/react-query';
import type { ApiGet } from '../../shared/interface';
import { getOperatorDirectory } from '../operatorApi';

export const operatorQueryKeys = {
  all: ['operators'] as const,
};

export const operatorDirectoryQuery = (get: ApiGet) =>
  queryOptions({
    queryKey: operatorQueryKeys.all,
    refetchInterval: false,
    queryFn: ({ signal }) => getOperatorDirectory(get, signal),
  });
