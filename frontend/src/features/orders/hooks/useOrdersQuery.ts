'use client';

import { useQuery } from '@tanstack/react-query';
import { ordersQuery } from '@/services/order/query/orderQuery';
import { browserGet } from '@/services/shared/axiosClient';
import type { Filters } from '@/services/shared/interface';

export const useOrdersQuery = (filters: Filters) =>
  useQuery(ordersQuery(browserGet, filters));
