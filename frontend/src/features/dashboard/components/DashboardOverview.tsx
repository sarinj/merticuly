'use client';

import Link from 'next/link';
import { useDashboardQuery } from '@/services/dashboard/query/useDashboardQuery';
import { DashboardPool } from './DashboardPool';
import { PageHeading, QueryMessage } from '@/components/ui/mes';
import { Metrics } from './Metrics';
import { CapacityStrip } from './CapacityStrip';
import { DashboardLiveOrdersTable } from './DashboardLiveOrdersTable';
import { cn } from '@/lib/utils';

export function DashboardOverview() {
  const query = useDashboardQuery();
  const data = query.data;
  return (
    <div className="p-6 grid grid-cols-[minmax(0,_1fr)] gap-6 min-w-[0] content-start mobile:py-4 mobile:px-3 mobile:gap-4 dashboard-page">
      <PageHeading
        title="Executive & Shop-Floor Overview"
        subtitle={
          data
            ? `End-to-end traceability across ${data.active_count + data.dispatched_count} manufacturing orders and discrete material allocation.`
            : 'Manufacturing traceability and material allocation.'
        }
      />
      {data ? (
        <>
          <Metrics data={data} />
          <CapacityStrip steps={data.steps} />
          <div className="grid grid-cols-[minmax(0,_2.08fr)_minmax(0,_1fr)] gap-6 items-start compact:gap-3 narrow:grid-cols-[minmax(0,_1fr)]">
            <DashboardLiveOrdersTable orders={data.active_orders} />
            <section
              className={cn(
                'bg-white border border-line rounded-lg min-w-[0] p-6',
                '[&>.section-heading]:items-center [&>.section-heading]:pb-1.5',
                '[&>.section-heading]:[border-bottom:1px_solid_var(--line)] [&>.section-heading]:mb-3.5',
                '[&_p]:text-[12px] compact:p-4 narrow:p-5'
              )}
            >
              <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
                <div>
                  <h2>Material Pool Allocation</h2>
                  <p className="text-muted">Consumed · Reserved · Unreserved</p>
                </div>
                <Link
                  href="/resources"
                  className="inline-flex items-center gap-1.5 text-primary font-[650] text-[12px] whitespace-nowrap hover:underline"
                >
                  Analytics
                </Link>
              </div>
              {data.resource_pools.map((pool) => (
                <DashboardPool key={pool.code} pool={pool} />
              ))}
            </section>
          </div>
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
