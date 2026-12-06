'use client';

import { useState } from 'react';
import { PlusSquare, SlidersHorizontal } from 'lucide-react';
import { useResourceAnalyticsQuery } from '@/services/resource/query/useResourceAnalyticsQuery';
import { Button } from '@/components/ui/button';
import {
  AllocationLegend,
  PageHeading,
  QueryMessage,
} from '@/components/ui/mes';
import { ResourcePoolCard } from './ResourcePoolCard';
import { AdjustLotStockModal } from './AdjustLotStockModal';
import { ReplenishResourceModal } from './ReplenishResourceModal';
import { MaterialBreakdownTable } from './MaterialBreakdownTable';
import { StockMovementLedger } from './StockMovementLedger';
import { cn } from '@/lib/utils';

export function ResourceAnalytics() {
  const [stockAction, setStockAction] = useState<'replenish' | 'adjust' | null>(
    null
  );
  const query = useResourceAnalyticsQuery();
  const data = query.data;
  return (
    <div
      className={cn(
        'p-6 grid grid-cols-[minmax(0,_1fr)] gap-6 min-w-[0] content-start',
        'mobile:py-4 mobile:px-3 mobile:gap-4 [&_.page-heading_.button]:border-primary',
        '[&>section:last-of-type_td]:px-4 [&>section:last-of-type_td]:py-[7px]',
        '[&>section:last-of-type_th]:px-4'
      )}
    >
      <PageHeading
        title="Resource & Inventory Monitor"
        subtitle="Discrete biomaterial lots, sterilization consumables, and UDI packaging kit reservations across Steps 1–5."
      >
        <div className="flex items-center gap-3 flex-wrap [&_.button:first-child]:!border-line">
          <Button
            variant="outline"
            disabled={
              !data?.resource_pools.some((pool) =>
                pool.lots.some((lot) => !lot.closed)
              )
            }
            onClick={() => setStockAction('adjust')}
          >
            <SlidersHorizontal size={16} />
            Adjust Stock
          </Button>
          <Button
            variant="outline"
            className="text-primary"
            disabled={!data?.resource_pools.length}
            onClick={() => setStockAction('replenish')}
          >
            <PlusSquare size={16} />
            Replenish Stock
          </Button>
        </div>
      </PageHeading>
      {data ? (
        <>
          <section>
            <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
              <h2>
                Material Pool Status ({data.resource_pools.length} Active Pools)
              </h2>
              <AllocationLegend />
            </div>
            <div className="grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-4 compact:gap-2 mobile:grid-cols-[repeat(auto-fit,_minmax(145px,_1fr))]">
              {data.resource_pools.map((pool) => (
                <ResourcePoolCard key={pool.code} pool={pool} />
              ))}
            </div>
          </section>
          <MaterialBreakdownTable pools={data.resource_pools} />
          <StockMovementLedger pools={data.resource_pools} />
          {stockAction === 'replenish' && (
            <ReplenishResourceModal
              pools={data.resource_pools}
              close={() => setStockAction(null)}
            />
          )}
          {stockAction === 'adjust' && (
            <AdjustLotStockModal
              pools={data.resource_pools}
              close={() => setStockAction(null)}
            />
          )}
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
