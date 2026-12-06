'use client';

import { useSyncExternalStore } from 'react';
import { Status, type Order } from '@/services/order/interface';
import type { Pool } from '@/services/resource/interface';
import type { Quantity, Unit } from '@/services/shared/interface';
import { Button } from './button';

export const statusStyles: Record<Status, { label: string; tone: string }> = {
  [Status.QUEUED]: { label: 'Queued', tone: 'neutral' },
  [Status.IN_PROGRESS]: { label: 'In Progress', tone: 'blue' },
  [Status.ON_HOLD]: { label: 'Quality Hold', tone: 'amber' },
  [Status.DISPATCHED]: { label: 'Dispatched', tone: 'green' },
};

const stageTones: Record<number, string> = {
  1: 'neutral',
  2: 'blue',
  3: 'violet',
  4: 'amber',
  5: 'green',
};
export const stageTone = (sequence: number) =>
  stageTones[sequence] ?? 'neutral';

export function actionLabel(order: Order) {
  if (order.status === Status.IN_PROGRESS)
    return order.current_step.sequence_number === 5
      ? 'Dispatch UDI'
      : 'Advance Step';
  if (order.status === Status.ON_HOLD) return 'Resolve Hold';
  if (order.status === Status.QUEUED) return 'Start Step';
  return 'View Audit';
}

interface BadgeProps {
  children: React.ReactNode;
  tone?: string;
}

export function Badge({ children, tone = 'neutral' }: BadgeProps) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

interface StatusBadgeProps {
  status: Status;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { label, tone } = statusStyles[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function amount(value: Quantity, unit: Unit) {
  const number = Number(value);
  return `${number.toLocaleString('en-US', { maximumFractionDigits: 2 })}${unit === 'units' ? (number === 1 ? ' unit' : ' units') : unit}`;
}

const minute = () => Math.floor(Date.now() / 60000);
const serverMinute = () => 0;
const subscribers = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;
function subscribe(callback: () => void) {
  subscribers.add(callback);
  clock ??= setInterval(
    () => subscribers.forEach((listener) => listener()),
    1000
  );
  return () => {
    subscribers.delete(callback);
    if (!subscribers.size) {
      clearInterval(clock);
      clock = undefined;
    }
  };
}
interface ElapsedProps {
  order: Order;
}

export function Elapsed({ order }: ElapsedProps) {
  const now = useSyncExternalStore(subscribe, minute, serverMinute);
  const queued = order.status === Status.QUEUED;
  const execution = order.current_execution;
  const timestamp = queued ? execution?.queued_at : execution?.started_at;
  if (!timestamp || order.status === Status.DISPATCHED) return <>—</>;
  const elapsed = now
    ? Math.max(0, now - Math.floor(Date.parse(timestamp) / 60000))
    : 0;
  return (
    <span className="mono whitespace-nowrap">
      {queued && 'Queue '}
      {now
        ? `${String(Math.floor(elapsed / 60)).padStart(2, '0')}h ${String(elapsed % 60).padStart(2, '0')}m`
        : '—h —m'}
    </span>
  );
}

interface PageHeadingProps {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
}

export function PageHeading({ title, subtitle, children }: PageHeadingProps) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

interface QueryMessageProps {
  error: Error | null;
  retry: () => void;
}

export function QueryMessage({ error, retry }: QueryMessageProps) {
  return (
    <div className="panel query-message" role={error ? 'alert' : 'status'}>
      {error ? (
        <>
          {error.message}{' '}
          <Button variant="outline" size="small" onClick={retry}>
            Retry
          </Button>
        </>
      ) : (
        'Loading manufacturing data…'
      )}
    </div>
  );
}

interface AllocationBarProps {
  pool: Pool;
}

export function AllocationBar({ pool }: AllocationBarProps) {
  const segments = [
    ['consumed', pool.consumed_total],
    ['reserved', pool.reserved_quantity],
    ['available', pool.unreserved_available],
  ] as const;
  return (
    <div
      className="allocation"
      role="img"
      aria-label={segments
        .map(([key, quantity]) => `${amount(quantity, pool.unit)} ${key}`)
        .join(', ')}
    >
      {segments.map(([key, quantity]) => (
        <span
          className={key}
          key={key}
          style={{
            width: `${pool.total_stock ? (Number(quantity) / Number(pool.total_stock)) * 100 : 0}%`,
          }}
        />
      ))}
    </div>
  );
}

export function AllocationLegend() {
  return (
    <div className="allocation-legend">
      <span>
        <i className="consumed" />
        Cumulative Consumed
      </span>
      <span>
        <i className="reserved" />
        Reserved by Active Steps
      </span>
      <span>
        <i className="available" />
        Unreserved Available
      </span>
    </div>
  );
}
