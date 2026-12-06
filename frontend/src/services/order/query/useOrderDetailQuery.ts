'use client';

import { useQuery } from '@tanstack/react-query';
import { orderDetailQuery } from './orderQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useOrderDetailQuery = (code: string) =>
  useQuery(orderDetailQuery(browserGet, code));
