import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { Pool } from '@/services/resource/interface';

interface DashboardPoolProps {
  pool: Pool;
}

export function DashboardPool({ pool }: DashboardPoolProps) {
  return (
    <div className="dashboard-pool [&+.dashboard-pool]:mt-[15px] [&_.section-heading]:mb-1 [&_strong]:text-[13px] [&_strong]:font-semibold">
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <strong>{pool.name}</strong>
        {pool.low_stock ? (
          <Badge tone="red">Low Stock</Badge>
        ) : (
          <small className="font-mono text-success">
            {amount(pool.unreserved_available, pool.unit)} Avail
          </small>
        )}
      </div>
      <AllocationBar pool={pool} />
      <div className="allocation-detail flex justify-between gap-1 mt-[5px] text-[#334155] text-[11px] font-mono">
        <span>
          {pool.unit === 'units'
            ? Number(pool.consumed_total)
            : amount(pool.consumed_total, pool.unit)}{' '}
          Cons ·{' '}
          {pool.unit === 'units'
            ? Number(pool.reserved_quantity)
            : amount(pool.reserved_quantity, pool.unit)}{' '}
          Res
        </span>
        <span>
          {pool.unit === 'units'
            ? Number(pool.unreserved_available)
            : amount(pool.unreserved_available, pool.unit)}{' '}
          Avail
        </span>
      </div>
    </div>
  );
}
