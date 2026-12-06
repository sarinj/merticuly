'use client';

import { useMesMutation } from '@/hooks/useMesMutations';
import {
  adjustStock,
  replenishResource,
} from '@/services/resource/resourceApi';

export const useReplenishResource = () => useMesMutation(replenishResource);

export const useAdjustStock = () => useMesMutation(adjustStock);
