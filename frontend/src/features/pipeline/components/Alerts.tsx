import { FlaskConical, Layers, TriangleAlert } from 'lucide-react';
import { Status } from '@/services/order/interface';
import type { Pipeline } from '@/services/pipeline/interface';
import { cn } from '@/lib/utils';
import { amount, Badge } from '@/components/ui/mes';

const alertCardClass = cn(
  'bg-white border border-line rounded-lg min-w-[0] min-h-[132px] p-4 flex flex-col gap-2',
  '[&_h3]:text-[11px] [&_h3]:font-[650] [&_h3]:uppercase [&_h3]:[letter-spacing:0.015em]',
  '[&_.section-heading]:text-[#334155] [&_strong]:text-[14px] [&_strong]:font-semibold [&_small]:block',
  '[&_small]:text-muted [&_small]:mt-auto [&_div>small]:mt-1'
);

interface AlertsProps {
  data: Pipeline;
}

export function Alerts({ data }: AlertsProps) {
  const occupied = data.steps.flatMap((step) => step.active_orders);
  const queued = data.steps.flatMap((step) => step.queued_orders);
  const urgent = occupied.filter((order) => order.priority === 'URGENT').length;
  const holds = occupied.filter(
    (order) => order.status === Status.ON_HOLD
  ).length;
  const bottlenecks = data.steps.filter((step) => step.is_bottleneck);
  return (
    <section
      className="grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-2 mobile:grid-cols-[repeat(2,_minmax(0,_1fr))] mobile:gap-1.5"
      aria-label="Operational alerts"
    >
      <article className={alertCardClass}>
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Active Orders in Flight</h3>
          <Layers size={15} className="text-primary" />
        </div>
        <strong>
          {occupied.length + queued.length} Orders · {urgent} Active Urgent
        </strong>
        <small className="font-mono">
          {occupied.length - holds} in active slots · {queued.length} queued ·{' '}
          {holds} hold
        </small>
      </article>
      <article
        className={cn(
          alertCardClass,
          bottlenecks.length > 0 &&
            'border-[#fda4af] bg-[#fff1f4aa] text-danger [&_.section-heading]:text-danger [&_small]:text-danger'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Active Bottleneck</h3>
          <TriangleAlert size={15} />
        </div>
        {bottlenecks.length ? (
          bottlenecks.map((step) => (
            <div key={step.code}>
              <strong>
                Step {step.sequence_number}: {step.short_name} —{' '}
                {step.occupied_stations.length}/{step.max_concurrent_capacity}{' '}
                Busy
              </strong>
              <small className="font-mono">
                {step.queued_orders.length} queued ·{' '}
                {
                  data.deficit_forecasts.filter(
                    (row) => row.step_sequence === step.sequence_number
                  ).length
                }{' '}
                stock locks
                {step.down_stations.length > 0 &&
                  ` · ${step.down_stations.length} down`}
              </small>
            </div>
          ))
        ) : (
          <strong>No active bottlenecks</strong>
        )}
      </article>
      <article className={alertCardClass}>
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Quality &amp; SLA Watch</h3>
          {!!holds && <Badge tone="amber">{holds} Hold</Badge>}
        </div>
        {data.hold_alerts.length ? (
          data.hold_alerts.map((order) => (
            <div key={order.order_code}>
              <strong>
                {order.order_code} ·{' '}
                {order.overdue ? 'Overdue' : 'Quality Hold'}
              </strong>
              <small className="font-mono">
                Step {order.current_step.sequence_number}
                {order.current_execution?.hold_reason &&
                  ` · ${order.current_execution.hold_reason}`}
              </small>
            </div>
          ))
        ) : (
          <strong>No holds or overdue orders</strong>
        )}
      </article>
      <article
        className={cn(
          alertCardClass,
          data.deficit_forecasts.length > 0 &&
            'border-[#fdba74] [&_.section-heading]:text-warning'
        )}
      >
        <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
          <h3>Material Forecast</h3>
          <FlaskConical size={15} />
        </div>
        {data.deficit_forecasts.length ? (
          data.deficit_forecasts.map((row) => (
            <div key={`${row.order_code}-${row.resource_code}`}>
              <strong>
                {row.name}: −{amount(row.deficit, row.unit)} Deficit (
                {row.order_code})
              </strong>
              <small className="font-mono">
                {amount(row.allocatable_unreserved, row.unit)} Avail vs{' '}
                {amount(row.baseline_quantity, row.unit)} Req
                {row.active_lot_number && ` · ${row.active_lot_number}`}
              </small>
            </div>
          ))
        ) : (
          <strong>No queued orders short on stock</strong>
        )}
      </article>
    </section>
  );
}
