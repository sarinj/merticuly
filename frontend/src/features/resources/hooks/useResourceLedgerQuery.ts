'use client';

import { useQuery } from '@tanstack/react-query';
import { resourceLedgerQuery } from '@/services/resource/query/resourceQuery';
import { browserGet } from '@/services/shared/axiosClient';
import type { Filters } from '@/services/shared/interface';

export const useResourceLedgerQuery = (filters: Filters) =>
  useQuery(resourceLedgerQuery(browserGet, filters));
