'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { replenishResource, adjustStock } from '../resourceApi';
import { mutationRefreshCallbacks } from '../../shared/mutationRefreshCallbacks';

export function useReplenishResourceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: replenishResource,
    ...mutationRefreshCallbacks(queryClient),
  });
}

export function useAdjustStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: adjustStock,
    ...mutationRefreshCallbacks(queryClient),
  });
}
