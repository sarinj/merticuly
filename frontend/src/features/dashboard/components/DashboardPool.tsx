import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { Pool } from '@/services/resource/interface';
import type { Quantity } from '@/services/shared/interface';

interface DashboardPoolProps {
  pool: Pool;
}

export function DashboardPool({ pool }: DashboardPoolProps) {
  const balance = (value: Quantity) =>
    pool.unit === 'units' ? Number(value) : amount(value, pool.unit);
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-sm/5 font-semibold">{pool.name}</h3>
        {pool.low_stock ? (
          <Badge
            tone="red"
            className="px-1.5 font-semibold tracking-[0.4px] text-rose-800"
          >
            Low Stock
          </Badge>
        ) : (
          <small className="font-mono text-[11px]/4 font-medium text-emerald-800">
            {amount(pool.unreserved_available, pool.unit)} Avail
          </small>
        )}
      </div>
      <AllocationBar pool={pool} />
      <div className="flex flex-wrap justify-between gap-x-1 font-mono text-[11px]/4 font-medium text-muted">
        <span>
          {balance(pool.consumed_total)} Cons ·{' '}
          {balance(pool.reserved_quantity)} Res
        </span>
        <span>{balance(pool.unreserved_available)} Avail</span>
      </div>
    </div>
  );
}
