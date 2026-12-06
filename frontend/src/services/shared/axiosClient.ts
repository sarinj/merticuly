'use client';

import axios from 'axios';
import { readOperator } from '@/lib/operator-selection';
import type { RequestOptions } from './interface';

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

const axiosClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api/v1/',
  timeout: 12000,
});

export async function browserGet<T>(path: string, options?: RequestOptions) {
  const { data } = await axiosClient.get<T>(path, options);
  return data;
}

export interface SignoffCredentials {
  username: string;
  password: string;
}

export async function postWithCredentials<T>(
  path: string,
  input: unknown,
  auth: SignoffCredentials
) {
  const { data } = await axiosClient.post<T>(path, input, { auth });
  return data;
}

function operatorHeaders() {
  const operator = readOperator();
  return operator ? { 'X-Operator-Id': operator } : undefined;
}

export function postAsOperator<Response = unknown>(
  path: string,
  input: unknown
) {
  return axiosClient.post<Response>(path, input, {
    headers: operatorHeaders(),
  });
}

export function patchAsOperator<Response = unknown>(
  path: string,
  input: unknown
) {
  return axiosClient.patch<Response>(path, input, {
    headers: operatorHeaders(),
  });
}

export function deleteAsOperator<Response = void>(path: string) {
  return axiosClient.delete<Response>(path, { headers: operatorHeaders() });
}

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
