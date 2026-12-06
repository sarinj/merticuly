'use client';

import { useSyncExternalStore } from 'react';
import { Status, type Order } from '@/services/order/interface';
import type { Pool } from '@/services/resource/interface';
import type { Quantity, Unit } from '@/services/shared/interface';
import { Button } from './button';
import { cn } from '@/lib/utils';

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

const badgeTones: Record<string, string> = {
  neutral: 'text-[#475569] bg-[#f1f5f9]',
  red: 'badge-red text-danger bg-red-soft',
  green: 'text-[#065f46] bg-green-soft',
  blue: 'text-primary bg-[#dceffb]',
  amber: 'text-warning bg-amber-soft',
  violet: 'text-[#6d28d9] bg-[#f3e8ff]',
};

interface BadgeProps {
  children: React.ReactNode;
  tone?: string;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'badge inline-flex w-[fit-content] items-center gap-[5px] rounded-[999px] py-0.5 px-2',
        'whitespace-nowrap text-[11px] leading-[14px] font-[550]',
        badgeTones[tone] ?? '',
        className
      )}
    >
      {children}
    </span>
  );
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
    <span className="font-mono whitespace-nowrap">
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
    <div
      className={cn(
        'page-heading flex justify-between items-center gap-4',
        '[&_p]:text-muted [&_p]:mt-1 [&>small]:self-end [&>small]:pb-0.5 mobile:flex-wrap mobile:items-start',
        'mobile:gap-2'
      )}
    >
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
    <div
      className="bg-white border border-line rounded-lg min-w-[0] p-[22px] flex items-center gap-3 min-h-[76px] text-muted"
      role={error ? 'alert' : 'status'}
    >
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
      className="flex h-2.5 w-full rounded-lg overflow-hidden bg-[#f1f5f9] [&_span]:h-full"
      role="img"
      aria-label={segments
        .map(([key, quantity]) => `${amount(quantity, pool.unit)} ${key}`)
        .join(', ')}
    >
      {segments.map(([key, quantity]) => (
        <span
          className={
            {
              consumed: 'bg-primary',
              reserved: 'bg-[#f59e0b]',
              available: 'bg-[#059669]',
            }[key]
          }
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
    <div
      className={cn(
        'flex flex-wrap justify-end items-center gap-[6px_16px] text-[#334155] text-[11px]',
        '[&_span]:inline-flex [&_span]:items-center [&_span]:gap-1.5 [&_span]:whitespace-nowrap [&_i]:h-2.5',
        '[&_i]:w-2.5 [&_i]:rounded-[3px] mobile:justify-start'
      )}
    >
      <span>
        <i className="bg-primary" />
        Cumulative Consumed
      </span>
      <span>
        <i className="bg-[#f59e0b]" />
        Reserved by Active Steps
      </span>
      <span>
        <i className="bg-[#059669]" />
        Unreserved Available
      </span>
    </div>
  );
}
