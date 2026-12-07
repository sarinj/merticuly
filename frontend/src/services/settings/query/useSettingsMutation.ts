'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { mutationRefreshCallbacks } from '@/services/shared/mutationRefreshCallbacks';

export function useSettingsMutation<T, R>(
  mutationFn: (input: T) => Promise<R>
) {
  const client = useQueryClient();
  return useMutation({ mutationFn, ...mutationRefreshCallbacks(client) });
}
