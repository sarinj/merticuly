'use client';

import { useQuery } from '@tanstack/react-query';
import { orderDetailQuery } from '@/services/order/query/orderQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useOrderDetailQuery = (code: string) =>
  useQuery(orderDetailQuery(browserGet, code));
