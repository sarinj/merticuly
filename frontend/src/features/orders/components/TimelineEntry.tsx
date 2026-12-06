import {
  type OrderAuditEvent,
  type OrderDetail,
} from '@/services/order/interface';
import { ictTimestamp } from '@/lib/ict';
import { TimelineMaterials } from './TimelineMaterials';
import { cn } from '@/lib/utils';

interface TimelineEntryProps {
  event: OrderAuditEvent;
  order: OrderDetail;
}

export function TimelineEntry({ event, order }: TimelineEntryProps) {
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
  const actor = event.operator_name;
  const detail = created ? (
    <>
      Case <span className="font-mono">{order.case_reference}</span> ·{' '}
      {order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}
      {actor && ` · ${actor}`}
    </>
  ) : started && event.station_code ? (
    <>
      {actor ? `Assigned to ${actor} on ` : 'Started on '}
      <span className="font-mono">{event.station_code}</span>
    </>
  ) : finished && event.station_code ? (
    <>
      {actor ? `Signed off by ${actor} on ` : 'Completed on '}
      <span className="font-mono">{event.station_code}</span>
    </>
  ) : (
    <>
      {event.detail}
      {actor && ` · ${actor}`}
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
      <TimelineMaterials eventType={event.event_type} lots={event.lots} />
      {!event.lots.length &&
        !event.station_code &&
        event.resource_summary_badge && (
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
