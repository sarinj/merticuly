import type { z } from 'zod';
import type { adjustStockSchema } from '@/features/resources/components/adjustStockSchema';
import type { replenishResourceSchema } from '@/features/resources/components/replenishResourceSchema';
import { postAsOperator } from '../shared/axiosClient';
import type { ApiGet, Filters, Page } from '../shared/interface';
import type { Analytics, StockMovement } from './interface';

export const getResourceAnalytics = (get: ApiGet, signal: AbortSignal) =>
  get<Analytics>('resources/analytics/', { signal });

export const getResourceLedger = (
  get: ApiGet,
  params: Filters,
  signal: AbortSignal
) => get<Page<StockMovement>>('resources/movements/', { params, signal });

export const replenishResource = (
  input: z.output<ReturnType<typeof replenishResourceSchema>>
) => postAsOperator('resources/replenish/', input);

export const adjustStock = (
  input: z.output<ReturnType<typeof adjustStockSchema>>
) => postAsOperator('resources/adjust/', input);
