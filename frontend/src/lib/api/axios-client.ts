'use client';

import axios from 'axios';

interface ErrorPayload {
  code?: string;
  message?: string;
  field_errors?: Record<string, unknown>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly fields: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const axiosClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1/',
  timeout: 12000,
});

axiosClient.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isCancel(error)) return Promise.reject(error);
  if (axios.isAxiosError<ErrorPayload>(error)) {
    const data = error.response?.data;
    return Promise.reject(
      new ApiError(
        data?.message ??
          (error.response
            ? 'The server could not complete the request.'
            : 'Could not reach the manufacturing API.'),
        data?.code,
        data?.field_errors
      )
    );
  }
  return Promise.reject(error);
});
