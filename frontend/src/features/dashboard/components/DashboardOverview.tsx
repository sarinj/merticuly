'use client';

import Link from 'next/link';
import { PageHeading, QueryMessage } from '@/components/ui/mes';
import { useDashboardQuery } from '@/services/dashboard/query/useDashboardQuery';
import { CapacityStrip } from './CapacityStrip';
import { DashboardLiveOrdersTable } from './DashboardLiveOrdersTable';
import { DashboardPool } from './DashboardPool';
import { Metrics } from './Metrics';

export function DashboardOverview() {
  const query = useDashboardQuery();
  const data = query.data;
  return (
    <div className="grid min-h-[calc(100dvh-64px)] min-w-0 content-start gap-6 bg-surface p-6 antialiased mobile:gap-4 mobile:px-3 mobile:py-4 [&_h1]:tracking-[-0.25px]">
      <PageHeading
        title="Overview"
        subtitle="Snapshot of active implant orders, urgent cases, pipeline capacity, and material availability."
      />
      {data ? (
        <>
          <Metrics data={data} />
          <CapacityStrip steps={data.steps} />
          <div className="grid grid-cols-3 items-start gap-6 compact:grid-cols-1">
            <DashboardLiveOrdersTable orders={data.active_orders} />
            <section
              aria-labelledby="dashboard-pools-heading"
              className="grid min-w-0 gap-4 rounded-lg border border-line bg-white p-6 mobile:p-4"
            >
              <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-line pb-2">
                <div>
                  <h2
                    id="dashboard-pools-heading"
                    className="text-base/6 tracking-normal"
                  >
                    Material Pool Allocation
                  </h2>
                  <p className="text-xs/4 text-muted">
                    Consumed · Reserved · Unreserved
                  </p>
                </div>
                <Link
                  href="/resources"
                  className="text-xs/4 font-semibold tracking-[0.2px] text-primary hover:underline"
                >
                  Analytics
                </Link>
              </header>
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
