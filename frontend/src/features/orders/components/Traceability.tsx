import { BadgeCheck } from 'lucide-react';
import { Status, type OrderDetail } from '@/services/order/interface';
import { ictTimestamp } from '@/lib/ict';
import { CompleteStep } from './CompleteStep';
import { ResolveHold } from './ResolveHold';
import { StartStep } from './StartStep';
import { TimelineEntry } from './TimelineEntry';
import { cn } from '@/lib/utils';

interface TraceabilityProps {
  order: OrderDetail;
}

export function Traceability({ order }: TraceabilityProps) {
  const execution = order.current_execution;
  const completed = order.completed_at
    ? ictTimestamp(order.completed_at)
    : null;
  const lots =
    execution?.requirements?.flatMap((row) => Object.keys(row.reserved_lots)) ??
    [];
  const forms = {
    [Status.QUEUED]: execution && (
      <StartStep order={order} execution={execution} />
    ),
    [Status.IN_PROGRESS]: execution && (
      <CompleteStep order={order} execution={execution} />
    ),
    [Status.ON_HOLD]: execution?.hold_id ? (
      <ResolveHold
        key={execution.hold_id}
        order={order}
        execution={execution}
        holdId={execution.hold_id}
      />
    ) : (
      <p role="status">Waiting for the current quality hold details.</p>
    ),
    [Status.DISPATCHED]: (
      <section
        className={cn(
          'grid gap-3 p-4 border rounded-lg',
          '[&_h3]:text-[16px] [&_.section-heading>span]:text-[11px] [&_form>.button]:w-full',
          'border-[#34d399] bg-[#ecfdf5] text-[#065f46]',
          '[&_h3]:flex [&_h3]:items-center [&_h3]:gap-2'
        )}
      >
        <h3>
          <BadgeCheck size={20} /> UDI Generated &amp; Dispatched
        </h3>
        <strong className="font-mono">{order.udi_code}</strong>
        <p className="[overflow-wrap:anywhere]">
          {order.hospital_code} ·{' '}
          {completed && (
            <time
              dateTime={order.completed_at ?? undefined}
              title="Bangkok time (UTC+7)"
            >
              {completed.date} · {completed.time}
            </time>
          )}
        </p>
      </section>
    ),
  };

  return (
    <>
      <ol
        className={cn(
          'grid grid-cols-[repeat(5,_minmax(0,_1fr))] gap-1 [padding:0_24px_16px]',
          '[border-bottom:1px_solid_var(--line)]',
          '[&_li]:[--track-color:#e2e8f0] [&_li]:grid [&_li]:content-start [&_li]:gap-1 [&_li]:min-w-[0]',
          '[&_li]:text-[#475569] [&_li]:text-[11px] [&_li]:font-semibold [&_li]:leading-[14px]',
          '[&_li]:[letter-spacing:0.4px] [&_.verified]:[--track-color:#059669] [&_.verified]:text-[#065f46]',
          '[&_.current]:[--track-color:#0284c7] [&_.current]:text-[#0369a1] mobile:px-4 tiny:[&_li]:text-[10px]',
          'tiny:[&_li]:[letter-spacing:0]'
        )}
        aria-label="Manufacturing stages"
      >
        {order.progress.map((step) => (
          <li
            key={step.code}
            className={cn(
              step.status === 'COMPLETED'
                ? 'verified'
                : step.sequence_number === order.current_step.sequence_number
                  ? 'current'
                  : ''
            )}
            aria-current={
              step.sequence_number === order.current_step.sequence_number
                ? 'step'
                : undefined
            }
          >
            <span
              className="h-1.5 rounded-full [background:var(--track-color)]"
              aria-hidden="true"
            />
            <span>
              {step.sequence_number}. {step.short_name}
            </span>
          </li>
        ))}
      </ol>
      <div className="p-6 mobile:p-4 grid gap-6 [&_h3]:text-[16px]">
        <dl
          className={cn(
            'bg-surface border border-line rounded-lg p-4 grid grid-cols-[repeat(auto-fit,_minmax(100px,_1fr))]',
            'gap-2',
            '[&_dt]:block [&_dt]:text-muted [&_dt]:text-[11px] [&_dd]:text-[11px] [&_dd]:mt-0.5 [&_dd]:font-mono',
            '[&_dd]:[overflow-wrap:anywhere]'
          )}
        >
          <div>
            <dt>
              {!lots.length && order.active_material_lot
                ? 'Material Lot / Batch'
                : 'Reserved Lot / Batch'}
            </dt>
            <dd>{lots.join(', ') || order.active_material_lot || '—'}</dd>
          </div>
          <div>
            <dt>Station</dt>
            <dd>{execution?.station_code || 'Unassigned'}</dd>
          </div>
          <div>
            <dt>Target Delivery</dt>
            <dd>
              <time dateTime={order.target_delivery_date}>
                {order.target_delivery_date}
              </time>
            </dd>
          </div>
        </dl>
        <div key={`${execution?.id}-${order.status}`}>
          {forms[order.status]}
        </div>
        <section>
          <h3>Material Timeline</h3>
          <ol
            className={cn(
              '[margin:8px_0_0_8px] [border-left:2px_solid_var(--line)] pl-4 grid gap-4',
              '[&_strong]:text-primary [&_strong]:font-semibold [&_.section-heading]:items-baseline',
              '[&_p]:text-muted [&_p]:text-[12px] [&_p]:leading-4 [&_p]:mt-1 [&_p]:[overflow-wrap:anywhere]',
              '[&_time]:text-muted [&_time]:text-[11px] [&_time]:whitespace-nowrap [&_li]:relative',
              '[&_li::before]:absolute [&_li::before]:top-1.5 [&_li::before]:left-[-21px] [&_li::before]:w-2',
              '[&_li::before]:h-2 [&_li::before]:rounded-[50%] [&_li::before]:bg-[#cbd5e1]',
              "[&_li::before]:[content:''] [&_li_strong]:text-ink [&_.timeline-started_strong]:text-primary",
              '[&_.timeline-started::before]:bg-medical-cyan [&_.timeline-completed_strong]:text-success',
              '[&_.timeline-completed::before]:bg-[#059669]'
            )}
          >
            {[...order.audit_events].reverse().map((event) => (
              <TimelineEntry key={event.id} event={event} order={order} />
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
