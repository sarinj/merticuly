import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { InventoryPool, Pool } from '@/services/resource/interface';
import { cn } from '@/lib/utils';

interface ResourcePoolCardProps {
  pool: InventoryPool;
}

export function ResourcePoolCard({ pool }: ResourcePoolCardProps) {
  const kit = pool.unit === 'units';
  const quantity = (value: Pool['total_stock']) =>
    kit ? Number(value).toLocaleString('en-US') : amount(value, pool.unit);
  return (
    <article
      className={cn(
        'flex min-h-[152px] min-w-0 flex-col items-start rounded-lg border bg-white p-4 compact:p-3',
        pool.low_stock ? 'border-[#fb7185]' : 'border-line'
      )}
    >
      <div className="flex min-h-5 w-full items-center justify-between gap-2">
        <h3 className="text-[12px]">{pool.name}</h3>
        {pool.low_stock && <Badge tone="red">Low Stock</Badge>}
      </div>
      <div className="my-0.5 min-h-[25px] leading-[1.25]">
        <strong className="font-mono text-[22px] font-[650] tracking-[-0.04em]">
          {quantity(pool.unreserved_available)}
        </strong>{' '}
        <small className="ml-1 whitespace-nowrap text-muted">
          {kit ? 'units Avail' : 'Unreserved'}
        </small>
      </div>
      <p className="font-mono text-muted text-[11px] mb-3">
        {pool.lots.length === 1
          ? pool.lots[0].lot_number
          : `${pool.lots.length} Lots`}{' '}
        · {amount(pool.total_stock, pool.unit)}
        {pool.lots.length !== 1 && ' Total'}
      </p>
      <AllocationBar pool={pool} />
      <div className="mt-auto flex w-full justify-between gap-1 whitespace-nowrap pt-2.5 font-mono text-[11px] text-slate-700">
        <span>Cons: {quantity(pool.consumed_total)}</span>
        <span>Res: {quantity(pool.reserved_quantity)}</span>
      </div>
    </article>
  );
}
