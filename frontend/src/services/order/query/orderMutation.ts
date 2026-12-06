'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createOrder,
  startStep,
  completeStep,
  holdOrder,
  resolveHold,
} from '../orderApi';
import { mutationRefreshCallbacks } from '../../shared/mutationRefreshCallbacks';

export function useCreateOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOrder,
    ...mutationRefreshCallbacks(queryClient),
  });
}

export function useStartStepMutation(code: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startStep.bind(null, code),
    ...mutationRefreshCallbacks(queryClient),
  });
}

export function useCompleteStepMutation(code: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: completeStep.bind(null, code),
    ...mutationRefreshCallbacks(queryClient),
  });
}

export function useHoldOrderMutation(code: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: holdOrder.bind(null, code),
    ...mutationRefreshCallbacks(queryClient),
  });
}

export function useResolveHoldMutation(code: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resolveHold.bind(null, code),
    ...mutationRefreshCallbacks(queryClient),
  });
}
