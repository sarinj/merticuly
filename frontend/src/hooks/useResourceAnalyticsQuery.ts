'use client';

import { useQuery } from '@tanstack/react-query';
import { resourceAnalyticsQuery } from '@/services/resource/query/resourceQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useResourceAnalyticsQuery = () =>
  useQuery(resourceAnalyticsQuery(browserGet));
