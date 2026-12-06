import { useState } from 'react';
import { Status, type Order } from '@/services/order/interface';

const filters = ['all', 'urgent', 'hold'] as const;
type LiveOrderFilter = (typeof filters)[number];

export function useDashboardLiveOrders(orders: Order[]) {
  const [filter, setFilter] = useState<LiveOrderFilter>('all');
  const visible = orders.filter((order) => {
    if (filter === 'urgent') return order.priority === 'URGENT';
    if (filter === 'hold') return order.status === Status.ON_HOLD;
    return true;
  });

  return { filter, setFilter, visible, filters };
}
