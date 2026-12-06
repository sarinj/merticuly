import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { Pool } from '@/services/resource/interface';

interface DashboardPoolProps {
  pool: Pool;
}

export function DashboardPool({ pool }: DashboardPoolProps) {
  return (
    <div className="dashboard-pool">
      <div className="section-heading">
        <strong>{pool.name}</strong>
        {pool.low_stock ? (
          <Badge tone="red">Low Stock</Badge>
        ) : (
          <small className="mono text-success">
            {amount(pool.unreserved_available, pool.unit)} Avail
          </small>
        )}
      </div>
      <AllocationBar pool={pool} />
      <div className="allocation-detail mono">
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
