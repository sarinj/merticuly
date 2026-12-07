import {
  materialShortName,
  type ResourceCode,
} from '@/services/resource/interface';
import {
  type OrderAuditEvent,
  type OrderDetail,
} from '@/services/order/interface';
import type { Unit } from '@/services/shared/interface';
import { ictTimestamp } from '@/lib/ict';
import { amount } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

interface TimelineEntryProps {
  event: OrderAuditEvent;
  order: OrderDetail;
}

export function TimelineEntry({ event, order }: TimelineEntryProps) {
  const started = event.event_type === 'STEP_STARTED';
  const finished = event.event_type === 'STEP_COMPLETED';
  const created = event.event_type === 'ORDER_CREATED';
  const reworked = event.event_type === 'SENT_TO_REWORK';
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
  const totals = new Map<
    ResourceCode,
    { quantity: number; unit: Unit; name: string }
  >();
  for (const lot of event.lots) {
    totals.set(lot.resource_code, {
      quantity:
        (totals.get(lot.resource_code)?.quantity ?? 0) + Number(lot.quantity),
      unit: lot.unit,
      name: lot.name,
    });
  }
  const summary = Array.from(
    totals,
    ([, { quantity, unit, name }]) =>
      `${amount(quantity, unit)} ${materialShortName(name)}`
  ).join(' · ');
  const split = event.lots.length > 1;
  const actor = event.operator_name;
  const detail = created ? (
    <>
      Case{' '}
      <span className="font-mono [overflow-wrap:anywhere]">
        {order.case_reference}
      </span>{' '}
      · {order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}
      {actor && ` · ${actor}`}
    </>
  ) : started && event.station_code ? (
    <>
      {actor ? `Assigned to ${actor} on ` : 'Started on '}
      <span className="font-mono">{event.station_code}</span>
      {summary && (
        <>
          {' '}
          · Reserved{' '}
          <span
            className="font-mono"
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
          · Deducted <span className="font-mono">{summary}</span>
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
      {(event.event_type === 'RETURNED_TO_QUEUE' || reworked) && summary && (
        <>
          {' '}
          · {reworked ? 'Used or scrapped' : 'Released'}{' '}
          <span className="font-mono">{summary}</span>
          {!split && ` from ${event.lots[0].lot_number}`}
        </>
      )}
    </>
  );

  return (
    <li
      className={cn(
        started
          ? 'timeline-started'
          : finished
            ? 'timeline-completed'
            : undefined
      )}
    >
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <strong>{title}</strong>
        <time
          className="font-mono"
          dateTime={event.created_at}
          title="Bangkok time (UTC+7)"
        >
          {timestamp.date} · {timestamp.time}
        </time>
      </div>
      <p>{detail}</p>
      {split && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {event.lots.map((lot) => (
            <span
              className={cn(
                'inline-block text-ink text-[11px] leading-4 font-medium bg-canvas border border-line py-0.5 px-2',
                'rounded [overflow-wrap:anywhere] font-mono'
              )}
              key={`${lot.resource_code}:${lot.lot_number}`}
            >
              {lot.lot_number} · {amount(lot.quantity, lot.unit)}
            </span>
          ))}
        </div>
      )}
      {!event.station_code && event.resource_summary_badge && (
        <span
          className={cn(
            'inline-block text-ink text-[11px] leading-4 font-medium bg-canvas border border-line py-0.5 px-2',
            'rounded [overflow-wrap:anywhere] font-mono'
          )}
        >
          {event.resource_summary_badge}
        </span>
      )}
    </li>
  );
}
