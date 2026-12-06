import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { OrdersDirectory } from './components/OrdersDirectory';
import { makeQueryClient } from '@/services/shared/queryClient';
import { queryOrders } from '@/services/order/query/orderServerQuery';

interface OrdersPageProps {
  searchParams: Promise<{ search?: string | string[] }>;
}

export async function OrdersPage({ searchParams }: OrdersPageProps) {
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
