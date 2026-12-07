import type { QueryClient } from '@tanstack/react-query';
import { ApiError } from './axiosClient';

export function mutationRefreshCallbacks(queryClient: QueryClient) {
  return {
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (error: Error) => {
      if (
        error instanceof ApiError &&
        [
          'station_unavailable',
          'stock_deficit',
          'invalid_state',
          'stale_stock',
          'stale_recipe',
        ].includes(error.code ?? '')
      ) {
        return queryClient.invalidateQueries();
      }
    },
  };
}
