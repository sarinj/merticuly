'use client';

import { BadgeCheck } from 'lucide-react';
import { Status, type OrderDetail } from '@/lib/api/types';
import { useOrderDetail } from '@/lib/hooks/use-mes-queries';
import { Overlay } from '@/components/ui/dialog';
import { ictTimestamp } from '@/lib/ict';
import { Badge, QueryMessage, StatusBadge } from '@/components/ui/mes';
import { CompleteStep, ResolveHold, StartStep } from './StepActions';

function Traceability({order}: {order: OrderDetail}) {
  const execution = order.current_execution;
  const completed = order.completed_at ? ictTimestamp(order.completed_at) : null;
  const lots = execution?.requirements?.flatMap(row => Object.keys(row.reserved_lots));
  const forms = {
    [Status.QUEUED]: <StartStep order={order} />,
    [Status.IN_PROGRESS]: <CompleteStep order={order} requirements={execution?.requirements ?? []} />,
    [Status.ON_HOLD]: <ResolveHold order={order} />,
    [Status.DISPATCHED]: <section className="action-panel dispatched-panel">
      <h3><BadgeCheck size={20} /> UDI Verified &amp; Dispatched</h3>
      <strong className="mono">{order.udi_code}</strong>
      <p>{order.hospital_code} · {completed && <time dateTime={order.completed_at ?? undefined} title="Bangkok time (UTC+7)">{completed.date} · {completed.time}</time>}</p>
    </section>,
  };

  return <>
    <ol className="drawer-progress" aria-label="Manufacturing stages">{order.progress.map(step =>
      <li key={step.code} className={step.status === 'COMPLETED' ? 'verified' :
        step.sequence_number === order.current_step.sequence_number ? 'current' : ''}
        aria-current={step.sequence_number === order.current_step.sequence_number ? 'step' : undefined}>
        <span className="drawer-progress-track" aria-hidden="true" />
        <span>{step.sequence_number}. {step.short_name}</span>
      </li>)}</ol>
    <div className="dialog-body drawer-body">
      <dl className="context-grid">
        <div><dt>Reserved Lot / Batch</dt><dd>{lots?.join(', ') || order.active_material_lot || '—'}</dd></div>
        <div><dt>Station</dt><dd>{execution?.station_code || 'Unassigned'}</dd></div>
        <div><dt>Target Delivery</dt><dd><time dateTime={order.target_delivery_date}>{order.target_delivery_date}</time></dd></div>
      </dl>
      <div key={`${order.current_step.code}-${order.status}-${execution?.attempt_number}`}>{forms[order.status]}</div>
      <section><h3>Immutable Audit &amp; Material Timeline</h3>
        <ol className="timeline">{[...order.audit_events].reverse().map(event => {
          const started = event.event_type === 'STEP_STARTED';
          const finished = event.event_type === 'STEP_COMPLETED';
          const title = event.step && (started || finished)
            ? `Step ${event.step.sequence_number} ${started ? 'Started' : 'Completed'} · ${event.step.name}`
            : event.title;
          return <li key={event.id} className={started ? 'timeline-started' : finished ? 'timeline-completed' : undefined}>
          <div className="section-heading"><strong>{title}</strong><time className="mono" dateTime={event.created_at} title="Bangkok time (UTC+7)">{ictTimestamp(event.created_at).time}</time></div>
          <p>{event.detail}{event.operator_id && <> · <span className="mono">{event.operator_id}</span></>}</p>
          {event.resource_summary_badge && <span className="timeline-resources mono">{event.resource_summary_badge}</span>}
        </li>;
        })}</ol>
      </section>
    </div>
  </>;
}

export function OrderTraceabilityDrawer({code, close}: {code: string; close: () => void}) {
  const query = useOrderDetail(code);
  const order = query.data;
  return <Overlay drawer close={close}
    title={<span className="drawer-title"><span className="mono">{code}</span>{order && <StatusBadge status={order.status} />}
      {order && <Badge tone={order.priority === 'URGENT' ? 'red' : 'neutral'}>{order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}</Badge>}</span>}
    description={order ? <>{order.implant_name} · <span className="mono">{order.case_reference}</span></> : undefined}>
    {order ? <Traceability order={order} /> : <div className="dialog-body"><QueryMessage error={query.error} retry={() => void query.refetch()} /></div>}
  </Overlay>;
}
