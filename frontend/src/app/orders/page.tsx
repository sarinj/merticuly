import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { OrdersDirectory } from '@/components/orders/OrdersDirectory';
import { makeQueryClient } from '@/lib/api/query-client';
import { mesKeys } from '@/lib/api/query-keys';
import { serverFetch } from '@/lib/api/server-fetch';
import type { OrdersPage } from '@/lib/api/types';

export const dynamic = 'force-dynamic';

export default async function Page({searchParams}: {searchParams: Promise<{search?: string | string[]}>}) {
  const value = (await searchParams).search;
  const search = typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const filters = search ? {search} : undefined;
  const client = makeQueryClient();
  await client.prefetchQuery({
    queryKey: mesKeys.orders(filters),
    queryFn: () => serverFetch<OrdersPage>(search ? `orders/?${new URLSearchParams({search})}` : 'orders/'),
  });
  return <HydrationBoundary state={dehydrate(client)}><OrdersDirectory key={search} initialSearch={search} /></HydrationBoundary>;
}
