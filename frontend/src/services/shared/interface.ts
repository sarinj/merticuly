export type Quantity = number | string;

export type Unit = 'g' | 'units';

export interface Step {
  sequence_number: number;
  code: string;
  name: string;
  short_name: string;
  max_concurrent_capacity: number;
}

export interface Page<T> {
  results: T[];
  count: number;
  page: number;
  page_count: number;
  page_size: number;
}

export type Filters = Record<string, string | number>;

export interface RequestOptions {
  params?: Filters;
  signal?: AbortSignal;
}

export type ApiGet = <T>(path: string, options?: RequestOptions) => Promise<T>;
