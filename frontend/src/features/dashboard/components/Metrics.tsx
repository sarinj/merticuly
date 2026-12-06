import { Archive, BadgeCheck, Workflow } from 'lucide-react';
import type { Dashboard } from '@/services/dashboard/interface';
import { amount, Badge } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

interface MetricsProps {
  data: Dashboard;
}

export function Metrics({ data }: MetricsProps) {
  const pools = data.active_reservations_summary;
  const rawMaterials = pools.filter((pool) => pool.unit === 'g');
  const rawSummary = rawMaterials
    .filter((pool) => Number(pool.reserved_quantity) > 0)
    .map(
      (pool) =>
        `${amount(pool.reserved_quantity, pool.unit)} ${pool.code === 'TI_POWDER' ? 'Ti' : 'PEEK'}`
    );
  const kits = pools
    .filter((pool) => pool.unit === 'units')
    .reduce((total, pool) => total + Number(pool.reserved_quantity), 0);
  const reservationSummary = [
    ...rawSummary,
    `${kits} ${kits === 1 ? 'Kit' : 'Kits'}`,
  ].join(' · ');
  const availability = rawMaterials
    .map(
      (pool) =>
        `${amount(pool.unreserved_available, pool.unit)} ${pool.code === 'TI_POWDER' ? 'Ti Unreserved' : 'PEEK Avail'}`
    )
    .join(' · ');
  const largestStage = Math.max(...data.stage_counts, 1);
  const generated = data.dispatched_count
    ? Math.round((data.udi_generated_count / data.dispatched_count) * 100)
    : 0;
  return (
    <section
      className="grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-4 compact:gap-2 mobile:grid-cols-[repeat(2,_minmax(0,_1fr))] mobile:gap-1.5"
      aria-label="Manufacturing KPIs"
    >
      <article
        className={cn(
          'bg-white border border-line rounded-lg min-w-[0] min-h-[124px] p-4 flex flex-col justify-between',
          'gap-1.5',
          '[&_h3]:text-[#334155] [&_h3]:text-[12px] [&_h3]:font-semibold [&_strong]:text-[22px]',
          '[&_strong]:font-[650] [&_strong]:[letter-spacing:-0.04em] compact:p-3'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Total Active Orders</h3>
          <Workflow size={16} className="text-primary" />
        </div>
        <div className="flex items-baseline justify-between gap-1.5 [&_small]:text-right [&_small]:font-[650]">
          <strong>{data.active_count}</strong>
          <small>
            <span className="text-success">
              {data.on_schedule_count} On Schedule
            </span>{' '}
            · <span className="text-warning">{data.overdue_count} Overdue</span>
          </small>
        </div>
      </article>
      <article
        className={cn(
          'bg-white border border-line rounded-lg min-w-[0] min-h-[124px] p-4 flex flex-col justify-between',
          'gap-1.5',
          '[&_h3]:text-[#334155] [&_h3]:text-[12px] [&_h3]:font-semibold [&_strong]:text-[22px]',
          '[&_strong]:font-[650] [&_strong]:[letter-spacing:-0.04em] compact:p-3'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Orders by Stage</h3>
          <small className="font-mono">S1–S5</small>
        </div>
        <div
          className={cn(
            'grid grid-cols-[repeat(5,_1fr)] gap-1.5',
            '[&_div_div]:flex [&_div_div]:items-end [&_div_div]:h-[29px] [&_div_div]:mb-1 [&_i]:block',
            '[&_i]:w-full [&_i]:rounded [&_i]:bg-[#0ea5e9] [&>div:nth-child(2)_i]:bg-medical-cyan',
            '[&>div:nth-child(4)_i]:bg-[#f59e0b] [&>div:nth-child(5)_i]:bg-[#059669]',
            '[&>div:first-child_i]:bg-[#475569] [&>div:nth-child(3)_i]:bg-[#7c3aed]'
          )}
          aria-label="Orders by stage"
        >
          {data.stage_counts.map((count, index) => (
            <div key={index} title={`Step ${index + 1}: ${count}`}>
              <div>
                <i style={{ height: `${(count / largestStage) * 100}%` }} />
              </div>
              <small className="font-mono">{count}</small>
            </div>
          ))}
        </div>
      </article>
      <article
        className={cn(
          'bg-white border border-line rounded-lg min-w-[0] min-h-[124px] p-4 flex flex-col justify-between',
          'gap-1.5',
          '[&_h3]:text-[#334155] [&_h3]:text-[12px] [&_h3]:font-semibold [&_strong]:text-[22px]',
          '[&_strong]:font-[650] [&_strong]:[letter-spacing:-0.04em] compact:p-3 [&_small]:block',
          '[&_small]:text-[#334155]'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Active Material Reservations</h3>
          <Archive size={16} className="text-primary" />
        </div>
        <div>
          <strong className="font-mono">{reservationSummary}</strong>
          <small className="font-mono">{availability}</small>
        </div>
      </article>
      <article
        className={cn(
          'bg-white border border-line rounded-lg min-w-[0] min-h-[124px] p-4 flex flex-col justify-between',
          'gap-1.5',
          '[&_h3]:text-[#334155] [&_h3]:text-[12px] [&_h3]:font-semibold [&_strong]:text-[22px]',
          '[&_strong]:font-[650] [&_strong]:[letter-spacing:-0.04em] compact:p-3'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Completed &amp; Dispatched</h3>
          <BadgeCheck size={16} className="text-success" />
        </div>
        <div className="flex items-baseline justify-between gap-1.5 [&_small]:text-right [&_small]:font-[650]">
          <strong>{data.dispatched_count}</strong>
          <Badge tone="green">{generated}% UDI Generated</Badge>
        </div>
      </article>
    </section>
  );
}
