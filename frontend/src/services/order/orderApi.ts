import type { z } from 'zod';
import type {
  completeStepSchema,
  holdOrderSchema,
  returnToQueueSchema,
  reworkOrderSchema,
  startStepSchema,
} from '@/features/orders/components/stepActionSchemas';
import type { createOrderSchema } from '@/features/orders/components/createOrderSchema';
import {
  postAsOperator,
  postWithCredentials,
  type SignoffCredentials,
} from '../shared/axiosClient';
import type { ApiGet, Filters } from '../shared/interface';
import type { OrderDetail, OrdersPage } from './interface';

export const getOrders = (get: ApiGet, params: Filters, signal: AbortSignal) =>
  get<OrdersPage>('orders/', { params, signal });

export const getOrderDetail = (
  get: ApiGet,
  code: string,
  signal: AbortSignal
) => get<OrderDetail>(`orders/${code}/`, { signal });

export type Resolution = (
  | { action: 'RESUME' }
  | (z.output<ReturnType<typeof reworkOrderSchema>> & { action: 'REWORK' })
) & { execution_id: number; hold_id: number };

export async function createOrder(input: z.output<typeof createOrderSchema>) {
  const { data } = await postAsOperator<OrderDetail>('orders/', input);
  return data;
}

export const startStep = (
  code: string,
  input: z.output<typeof startStepSchema> & { execution_id: number }
) => postAsOperator(`orders/${code}/start-step/`, input);

export const completeStep = (
  code: string,
  input: z.output<ReturnType<typeof completeStepSchema>> & {
    qa_verified: true;
    execution_id: number;
  }
) => postAsOperator(`orders/${code}/complete-step/`, input);

export const holdOrder = (
  code: string,
  input: z.output<typeof holdOrderSchema> & { execution_id: number }
) => postAsOperator(`orders/${code}/hold/`, input);

export const returnToQueue = (
  code: string,
  input: z.output<typeof returnToQueueSchema> & { execution_id: number }
) => postAsOperator<OrderDetail>(`orders/${code}/return-to-queue/`, input);

export const resolveHold = (
  code: string,
  input: Resolution,
  credentials: SignoffCredentials
) =>
  postWithCredentials<OrderDetail>(
    `orders/${code}/resolve-hold/`,
    input,
    credentials
  );
