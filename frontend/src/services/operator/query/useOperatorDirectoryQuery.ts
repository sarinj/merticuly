'use client';

import { useQuery } from '@tanstack/react-query';
import { operatorDirectoryQuery } from './operatorQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useOperatorDirectoryQuery = () =>
  useQuery(operatorDirectoryQuery(browserGet));
