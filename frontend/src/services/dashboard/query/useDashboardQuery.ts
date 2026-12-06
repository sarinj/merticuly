'use client';

import { useQuery } from '@tanstack/react-query';
import { dashboardQuery } from './dashboardQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const useDashboardQuery = () => useQuery(dashboardQuery(browserGet));
