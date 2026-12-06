'use client';

import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, axiosClient } from '@/lib/api/axios-client';
import { readOperator } from '@/lib/operator-selection';
import { mesKeys } from '@/lib/api/query-keys';
import type {
  adjustStockSchema,
  completeStepSchema,
  createOrderSchema,
  holdOrderSchema,
  replenishResourceSchema,
  reworkOrderSchema,
  startStepSchema,
} from '@/lib/schemas/mes-schemas';

function useMesMutation<Input>(path: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => {
      const operator = readOperator();
      return axiosClient.post(
        path,
        input,
        operator ? { headers: { 'X-Operator-Id': operator } } : undefined
      );
    },
    onSuccess: () => client.invalidateQueries({ queryKey: mesKeys.all }),
    onError: (error) => {
      if (
        error instanceof ApiError &&
        [
          'station_unavailable',
          'stock_deficit',
          'invalid_state',
          'stale_stock',
        ].includes(error.code ?? '')
      ) {
        void client.invalidateQueries({ queryKey: mesKeys.all });
      }
    },
  });
}

type Resolution =
  | { action: 'RESUME' }
  | (z.output<ReturnType<typeof reworkOrderSchema>> & { action: 'REWORK' });

export const useCreateOrder = () =>
  useMesMutation<z.output<typeof createOrderSchema>>('orders/');
export const useStartStep = (code: string) =>
  useMesMutation<z.output<typeof startStepSchema>>(
    `orders/${code}/start-step/`
  );
export const useCompleteStep = (code: string) =>
  useMesMutation<z.output<typeof completeStepSchema> & { qa_verified: true }>(
    `orders/${code}/complete-step/`
  );
export const useHoldOrder = (code: string) =>
  useMesMutation<z.output<typeof holdOrderSchema>>(`orders/${code}/hold/`);
export const useResolveHold = (code: string) =>
  useMesMutation<Resolution>(`orders/${code}/resolve-hold/`);
export const useReplenishResource = () =>
  useMesMutation<z.output<typeof replenishResourceSchema>>(
    'resources/replenish/'
  );
export const useAdjustStock = () =>
  useMesMutation<z.output<typeof adjustStockSchema>>('resources/adjust/');
