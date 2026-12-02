import { AllocationBar, amount, Badge } from '@/components/ui/mes';
import type { Pool } from '@/lib/api/types';

const shortNames: Record<string, string> = {
  'ti-6al-4v': 'Ti-6Al-4V',
  'peek-filament': 'PEEK',
  'machine-hours': 'DMLS/CNC',
  'specialist-labor': 'Biomed/QC',
  'udi-kit': 'UDI Kit',
};

export function CompactPool({pool}: {pool: Pool}) {
  return <div className="compact-pool">
    <div><strong>{shortNames[pool.code] ?? pool.name}</strong>
      <span className="mono">{Number(pool.consumed_quantity)}/{Number(pool.reserved_quantity)}/{amount(pool.unreserved_available, pool.unit)}</span></div>
    <AllocationBar pool={pool} />
  </div>;
}

export function DashboardPool({pool}: {pool: Pool}) {
  return <div className="dashboard-pool">
    <div className="section-heading"><strong>{pool.name}</strong>
      {pool.low_stock ? <Badge tone="red">Low Stock</Badge> :
        <small className="mono text-success">{amount(pool.unreserved_available, pool.unit)} Avail</small>}</div>
    <AllocationBar pool={pool} />
    <div className="allocation-detail mono"><span>{pool.unit === 'units' ? Number(pool.consumed_quantity) : amount(pool.consumed_quantity, pool.unit)} Cons · {pool.unit === 'units' ? Number(pool.reserved_quantity) : amount(pool.reserved_quantity, pool.unit)} Res</span>
      <span>{pool.unit === 'units' ? Number(pool.unreserved_available) : amount(pool.unreserved_available, pool.unit)} Avail</span></div>
  </div>;
}

export function ResourcePoolCard({pool}: {pool: Pool}) {
  const kit = pool.unit === 'units';
  const quantity = (value: Pool['total_capacity']) => kit ? Number(value).toLocaleString('en-US') : amount(value, pool.unit);
  const title = pool.code === 'machine-hours' ? 'DMLS / CNC Time' : pool.name;
  return <article className={`panel pool-card ${pool.low_stock ? 'low-stock' : ''}`}>
    <Badge tone={pool.low_stock ? 'red' : 'green'}>{pool.low_stock ? 'Low Stock' : 'Healthy'}</Badge>
    <h3>{title}</h3>
    <div className="pool-value"><strong className="mono">{quantity(pool.unreserved_available)}</strong> <small>{kit ? 'units Avail' : 'Unreserved'}</small></div>
    <p className="mono pool-lot">{pool.active_lot_number || 'Pool Total'} · {amount(pool.total_capacity, pool.unit)}</p>
    <AllocationBar pool={pool} />
    <div className="allocation-detail mono"><span>Cons: {quantity(pool.consumed_quantity)}</span><span>Res: {quantity(pool.reserved_quantity)}</span></div>
  </article>;
}
