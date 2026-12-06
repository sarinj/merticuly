'use client';

import { BadgeCheck } from 'lucide-react';
import {
  materialShortNames,
  type ResourceCode,
} from '@/services/resource/interface';
import {
  Status,
  type OrderAuditEvent,
  type OrderDetail,
} from '@/services/order/interface';
import type { Unit } from '@/services/shared/interface';
import { useOrderDetailQuery } from '@/services/order/query/useOrderDetailQuery';
import { Overlay } from '@/components/ui/dialog';
import { ictTimestamp } from '@/lib/ict';
import { amount, Badge, QueryMessage, StatusBadge } from '@/components/ui/mes';
import { CompleteStep, ResolveHold, StartStep } from './StepActions';

interface TimelineEntryProps {
  event: OrderAuditEvent;
  order: OrderDetail;
}

function TimelineEntry({ event, order }: TimelineEntryProps) {
  const started = event.event_type === 'STEP_STARTED';
  const finished = event.event_type === 'STEP_COMPLETED';
  const created = event.event_type === 'ORDER_CREATED';
  const sequence = event.step?.sequence_number;
  const stepName =
    sequence === 1
      ? 'CAD & 3D Treatment Design'
      : sequence === 2
        ? order.implant_category === 'CRANIAL_PEEK'
          ? '3D Printing'
          : '3D Printing / Ti Milling'
        : event.step?.name;
  const title =
    sequence && (started || finished)
      ? `Step ${sequence} ${started ? 'Started' : 'Completed'} · ${stepName}`
      : created
        ? 'Manufacturing Order Created'
        : event.title;
  const timestamp = ictTimestamp(event.created_at);
  const totals = new Map<ResourceCode, { quantity: number; unit: Unit }>();
  for (const lot of event.lots) {
    totals.set(lot.resource_code, {
      quantity:
        (totals.get(lot.resource_code)?.quantity ?? 0) + Number(lot.quantity),
      unit: lot.unit,
    });
  }
  const summary = Array.from(
    totals,
    ([code, { quantity, unit }]) =>
      `${amount(quantity, unit)} ${materialShortNames[code]}`
  ).join(' · ');
  const split = event.lots.length > 1;
  const actor = event.operator_name;
  const detail = created ? (
    <>
      Case <span className="mono">{order.case_reference}</span> ·{' '}
      {order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}
      {actor && ` · ${actor}`}
    </>
  ) : started && event.station_code ? (
    <>
      {actor ? `Assigned to ${actor} on ` : 'Started on '}
      <span className="mono">{event.station_code}</span>
      {summary && (
        <>
          {' '}
          · Reserved{' '}
          <span
            className="mono"
            title={split ? undefined : event.lots[0]?.lot_number}
          >
            {summary}
          </span>
          {split && ` (${event.lots.length} lots)`}
        </>
      )}
    </>
  ) : finished && event.station_code ? (
    <>
      {actor ? `Signed off by ${actor}` : event.detail}
      {actor && summary && (
        <>
          {' '}
          · Deducted <span className="mono">{summary}</span>
          {split
            ? ` (${event.lots.length} lots)`
            : ` from ${event.lots[0]?.lot_number}`}
        </>
      )}
    </>
  ) : (
    <>
      {event.detail}
      {actor && ` · ${actor}`}
    </>
  );

  return (
    <li
      className={
        started
          ? 'timeline-started'
          : finished
            ? 'timeline-completed'
            : undefined
      }
    >
      <div className="section-heading">
        <strong>{title}</strong>
        <time
          className="mono"
          dateTime={event.created_at}
          title="Bangkok time (UTC+7)"
        >
          {timestamp.date} · {timestamp.time}
        </time>
      </div>
      <p>{detail}</p>
      {split && (
        <div className="timeline-lots">
          {event.lots.map((lot) => (
            <span
              className="timeline-resources mono"
              key={`${lot.resource_code}:${lot.lot_number}`}
            >
              {lot.lot_number} · {amount(lot.quantity, lot.unit)}
            </span>
          ))}
        </div>
      )}
      {!event.station_code && event.resource_summary_badge && (
        <span className="timeline-resources mono">
          {event.resource_summary_badge}
        </span>
      )}
    </li>
  );
}

interface TraceabilityProps {
  order: OrderDetail;
}

function Traceability({ order }: TraceabilityProps) {
  const execution = order.current_execution;
  const completed = order.completed_at
    ? ictTimestamp(order.completed_at)
    : null;
  const lots = execution?.requirements?.flatMap((row) =>
    Object.keys(row.reserved_lots)
  );
  const forms = {
    [Status.QUEUED]: <StartStep order={order} />,
    [Status.IN_PROGRESS]: (
      <CompleteStep
        order={order}
        requirements={execution?.requirements ?? []}
      />
    ),
    [Status.ON_HOLD]: <ResolveHold order={order} />,
    [Status.DISPATCHED]: (
      <section className="action-panel dispatched-panel">
        <h3>
          <BadgeCheck size={20} /> UDI Verified &amp; Dispatched
        </h3>
        <strong className="mono">{order.udi_code}</strong>
        <p>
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
      <ol className="drawer-progress" aria-label="Manufacturing stages">
        {order.progress.map((step) => (
          <li
            key={step.code}
            className={
              step.status === 'COMPLETED'
                ? 'verified'
                : step.sequence_number === order.current_step.sequence_number
                  ? 'current'
                  : ''
            }
            aria-current={
              step.sequence_number === order.current_step.sequence_number
                ? 'step'
                : undefined
            }
          >
            <span className="drawer-progress-track" aria-hidden="true" />
            <span>
              {step.sequence_number}. {step.short_name}
            </span>
          </li>
        ))}
      </ol>
      <div className="dialog-body drawer-body">
        <dl className="context-grid">
          <div>
            <dt>Reserved Lot / Batch</dt>
            <dd>{lots?.join(', ') || order.active_material_lot || '—'}</dd>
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
        <div
          key={`${order.current_step.code}-${order.status}-${execution?.attempt_number}`}
        >
          {forms[order.status]}
        </div>
        <section>
          <h3>Material Timeline</h3>
          <ol className="timeline">
            {[...order.audit_events].reverse().map((event) => (
              <TimelineEntry key={event.id} event={event} order={order} />
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

interface OrderTraceabilityDrawerProps {
  code: string;
  close: () => void;
}

export function OrderTraceabilityDrawer({
  code,
  close,
}: OrderTraceabilityDrawerProps) {
  const query = useOrderDetailQuery(code);
  const order = query.data;
  return (
    <Overlay
      drawer
      close={close}
      title={
        <span className="drawer-title">
          <span className="mono">{code}</span>
          {order && <StatusBadge status={order.status} />}
          {order && (
            <Badge tone={order.priority === 'URGENT' ? 'red' : 'neutral'}>
              {order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}
            </Badge>
          )}
        </span>
      }
      description={
        order ? (
          <>
            {order.implant_name} ·{' '}
            <span className="mono">{order.case_reference}</span>
          </>
        ) : undefined
      }
    >
      {order ? (
        <Traceability order={order} />
      ) : (
        <div className="dialog-body">
          <QueryMessage
            error={query.error}
            retry={() => void query.refetch()}
          />
        </div>
      )}
    </Overlay>
  );
}
