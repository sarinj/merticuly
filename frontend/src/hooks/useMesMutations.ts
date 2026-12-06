'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  completeStep,
  createOrder,
  holdOrder,
  resolveHold,
  startStep,
} from '@/services/order/orderApi';
import { ApiError } from '@/services/shared/axiosClient';

export function useMesMutation<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries(),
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
        void client.invalidateQueries();
      }
    },
  });
}

export const useCreateOrder = () => useMesMutation(createOrder);
export const useStartStep = (code: string) =>
  useMesMutation(startStep.bind(null, code));
export const useCompleteStep = (code: string) =>
  useMesMutation(completeStep.bind(null, code));
export const useHoldOrder = (code: string) =>
  useMesMutation(holdOrder.bind(null, code));
export const useResolveHold = (code: string) =>
  useMesMutation(resolveHold.bind(null, code));
