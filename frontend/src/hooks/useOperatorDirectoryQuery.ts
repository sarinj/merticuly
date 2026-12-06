'use client';

import { useQuery } from '@tanstack/react-query';
import { operatorDirectoryQuery } from '@/services/operator/query/operatorQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useOperatorDirectoryQuery = () =>
  useQuery(operatorDirectoryQuery(browserGet));
