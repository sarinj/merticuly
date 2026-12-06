import type { z } from 'zod';
import type {
  completeStepSchema,
  holdOrderSchema,
  reworkOrderSchema,
  startStepSchema,
} from '@/features/orders/components/stepActionSchemas';
import type { createOrderSchema } from '@/features/orders/components/createOrderSchema';
import { postAsOperator } from '../shared/axiosClient';
import type { ApiGet, Filters } from '../shared/interface';
import type { OrderDetail, OrdersPage } from './interface';

export const getOrders = (get: ApiGet, params: Filters, signal: AbortSignal) =>
  get<OrdersPage>('orders/', { params, signal });

export const getOrderDetail = (
  get: ApiGet,
  code: string,
  signal: AbortSignal
) => get<OrderDetail>(`orders/${code}/`, { signal });

type Resolution =
  | { action: 'RESUME' }
  | (z.output<ReturnType<typeof reworkOrderSchema>> & { action: 'REWORK' });

export const createOrder = (input: z.output<typeof createOrderSchema>) =>
  postAsOperator('orders/', input);

export const startStep = (
  code: string,
  input: z.output<typeof startStepSchema>
) => postAsOperator(`orders/${code}/start-step/`, input);

export const completeStep = (
  code: string,
  input: z.output<typeof completeStepSchema> & { qa_verified: true }
) => postAsOperator(`orders/${code}/complete-step/`, input);

export const holdOrder = (
  code: string,
  input: z.output<typeof holdOrderSchema>
) => postAsOperator(`orders/${code}/hold/`, input);

export const resolveHold = (code: string, input: Resolution) =>
  postAsOperator(`orders/${code}/resolve-hold/`, input);
