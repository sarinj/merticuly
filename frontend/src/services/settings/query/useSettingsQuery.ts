'use client';

import { useQuery } from '@tanstack/react-query';
import { browserGet } from '@/services/shared/axiosClient';
import { settingsQuery } from './settingsQuery';

export const useSettingsQuery = () => useQuery(settingsQuery(browserGet));
