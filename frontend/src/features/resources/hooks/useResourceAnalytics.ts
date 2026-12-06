import { useState } from 'react';
import { useResourceAnalyticsQuery } from '@/services/resource/query/useResourceAnalyticsQuery';

export function useResourceAnalytics() {
  const [stockAction, setStockAction] = useState<'replenish' | 'adjust' | null>(
    null
  );
  const query = useResourceAnalyticsQuery();
  const pools = query.data?.resource_pools;
  const canAdjustStock =
    pools?.some((pool) => pool.lots.some((lot) => !lot.closed)) ?? false;
  const canReplenishStock = Boolean(pools?.length);

  return {
    query,
    stockAction,
    canAdjustStock,
    canReplenishStock,
    openAdjustStock: () => setStockAction('adjust'),
    openReplenishStock: () => setStockAction('replenish'),
    closeStockAction: () => setStockAction(null),
  };
}
