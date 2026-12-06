'use client';

import { useQuery } from '@tanstack/react-query';
import { pipelineQuery } from '@/services/pipeline/query/pipelineQuery';
import { browserGet } from '@/services/shared/axiosClient';

export const usePipelineQuery = () => useQuery(pipelineQuery(browserGet));
