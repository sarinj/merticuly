import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { InventoryPool, Pool } from '@/services/resource/interface';

interface ResourcePoolCardProps {
  pool: InventoryPool;
}

export function ResourcePoolCard({ pool }: ResourcePoolCardProps) {
  const kit = pool.unit === 'units';
  const quantity = (value: Pool['total_stock']) =>
    kit ? Number(value).toLocaleString('en-US') : amount(value, pool.unit);
  return (
    <article className={`panel pool-card ${pool.low_stock ? 'low-stock' : ''}`}>
      <div className="pool-card-heading">
        <h3>{pool.name}</h3>
        {pool.low_stock && <Badge tone="red">Low Stock</Badge>}
      </div>
      <div className="pool-value">
        <strong className="mono">{quantity(pool.unreserved_available)}</strong>{' '}
        <small>{kit ? 'units Avail' : 'Unreserved'}</small>
      </div>
      <p className="mono pool-lot">
        {pool.lots.length === 1
          ? pool.lots[0].lot_number
          : `${pool.lots.length} Lots`}{' '}
        · {amount(pool.total_stock, pool.unit)}
        {pool.lots.length !== 1 && ' Total'}
      </p>
      <AllocationBar pool={pool} />
      <div className="allocation-detail mono">
        <span>Cons: {quantity(pool.consumed_total)}</span>
        <span>Res: {quantity(pool.reserved_quantity)}</span>
      </div>
    </article>
  );
}
