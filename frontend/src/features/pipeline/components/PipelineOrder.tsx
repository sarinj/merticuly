import { ArrowRight } from 'lucide-react';
import { materialShortName } from '@/services/resource/interface';
import { Status, type Order } from '@/services/order/interface';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import { amount, Badge, Elapsed, stageTone } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

const implantShort: Record<string, string> = {
  'Custom Titanium Cranial Plate': 'Cranial Plate',
  'Mandibular Reconstruction Plate': 'Mandibular Plate',
  'Orbital Floor Mesh Implant': 'Orbital Floor Mesh',
  'PEEK Cranial Prosthesis': 'PEEK Prosthesis',
};

interface PipelineOrderProps {
  order: Order;
  stationDown?: boolean;
}

export function PipelineOrder({
  order,
  stationDown = false,
}: PipelineOrderProps) {
  const open = useOpenOrder();
  const execution = order.current_execution;
  const queued = order.status === Status.QUEUED;
  const hold = order.status === Status.ON_HOLD;
  const requirements = execution?.requirements ?? [];
  const locked = requirements.some((row) => Number(row.deficit) > 0);
  return (
    <article
      className={cn(
        'grid min-w-0 grid-cols-[minmax(0,_1fr)] gap-1 rounded-lg border border-line bg-white p-2',
        '[&_.button]:mt-1 [&_.section-heading>small]:text-right',
        '[&_.resource-pills>span:not(.badge)]:whitespace-normal',
        queued && 'border-dashed border-slate-300',
        locked &&
          'border-solid border-[color:var(--bottleneck-border)] [&_.badge-red]:bg-rose-600 [&_.badge-red]:text-white',
        hold && 'border-[color:var(--hold-border)]'
      )}
    >
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <Badge
          tone={
            hold
              ? 'amber'
              : queued
                ? 'neutral'
                : stageTone(order.current_step.sequence_number)
          }
        >
          {queued ? (
            'Queued'
          ) : (
            <span className="font-mono">{execution?.station_code}</span>
          )}
        </Badge>
        <small className={cn(order.overdue ? 'text-danger' : 'text-muted')}>
          {order.overdue && 'Overdue · '}
          <Elapsed order={order} />
        </small>
      </div>
      <div className="text-[11px] [&_.order-link]:text-[11px]">
        <button
          className="order-link hover:underline [td_&]:whitespace-nowrap text-[12px] font-semibold font-mono"
          onClick={() => open(order.order_code)}
        >
          {order.order_code}
        </button>{' '}
        ·{' '}
        {Object.hasOwn(implantShort, order.implant_name)
          ? implantShort[order.implant_name]
          : order.implant_name}
      </div>
      <div
        className={cn(
          'resource-pills flex flex-wrap gap-1 items-center',
          '[&>span:not(.badge)]:whitespace-nowrap [&>span:not(.badge)]:py-0.5 [&>span:not(.badge)]:px-1.5',
          '[&>span:not(.badge)]:bg-[#f1f5f9] [&>span:not(.badge)]:text-[#334155] [&>span:not(.badge)]:rounded',
          '[&>span:not(.badge)]:text-[11px] [&>span:not(.badge)]:font-mono',
          '[&>span.deficit:not(.badge)]:bg-red-soft [&>span.deficit:not(.badge)]:text-danger'
        )}
      >
        {order.priority === 'URGENT' && <Badge tone="red">Urgent</Badge>}
        {stationDown && <Badge tone="red">Station Down</Badge>}
        {hold && execution?.hold_reason && (
          <Badge tone="amber">{execution.hold_reason}</Badge>
        )}
        {queued && !requirements.length && (
          <span>
            Step {order.current_step.sequence_number}:{' '}
            {order.current_step.sequence_number === 1
              ? 'Digital CAD'
              : 'CMM Check'}
          </span>
        )}
        {requirements.map((row) => (
          <span
            className={cn(Number(row.deficit) > 0 && 'deficit')}
            key={row.resource_code}
          >
            {Number(row.deficit) > 0 && 'Needs '}
            {row.unit === 'units'
              ? Number(row.reserved_quantity ?? row.baseline_quantity)
              : amount(
                  row.reserved_quantity ?? row.baseline_quantity,
                  row.unit
                )}{' '}
            {row.resource_code === 'TI_POWDER' && Number(row.deficit) > 0
              ? 'Ti'
              : materialShortName(row.name)}
            {!queued &&
              (row.reserved_quantity == null ? ' On completion' : ' Reserved')}
            {Number(row.deficit) > 0 &&
              ` (−${amount(row.deficit, row.unit)} Deficit)`}
          </span>
        ))}
      </div>
      <Button
        size="small"
        variant={
          hold
            ? 'warning'
            : order.priority === 'URGENT' && !queued
              ? 'primary'
              : 'outline'
        }
        onClick={() => open(order.order_code)}
      >
        {hold ? 'Resolve Hold' : queued ? 'Start Step' : 'Complete & Advance'}
        {!queued && <ArrowRight size={13} />}
      </Button>
    </article>
  );
}
