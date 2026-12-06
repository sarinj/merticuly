import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { OrdersDirectory } from '@/components/orders/OrdersDirectory';
import { makeQueryClient } from '@/lib/api/query-client';
import { queryOrders } from '@/lib/api/server-queries';

export const dynamic = 'force-dynamic';

interface OrdersPageProps {
  searchParams: Promise<{ search?: string | string[] }>;
}

export default async function Page({ searchParams }: OrdersPageProps) {
  const value = (await searchParams).search;
  const search = typeof value === 'string' ? value.trim().slice(0, 100) : '';
  const client = makeQueryClient();
  await queryOrders(client, search);
  return (
    <HydrationBoundary state={dehydrate(client)}>
      <OrdersDirectory key={search} initialSearch={search} />
    </HydrationBoundary>
  );
}
