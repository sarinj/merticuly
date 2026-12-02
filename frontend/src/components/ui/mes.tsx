'use client';

import { useSyncExternalStore } from 'react';
import { Status, type Order, type Pool, type Quantity, type Unit } from '@/lib/api/types';
import { Button } from './button';

export const statusStyles: Record<Status, {label: string; tone: string}> = {
  [Status.QUEUED]: {label: 'Queued', tone: 'neutral'},
  [Status.IN_PROGRESS]: {label: 'In Progress', tone: 'blue'},
  [Status.ON_HOLD]: {label: 'Quality Hold', tone: 'amber'},
  [Status.DISPATCHED]: {label: 'Dispatched', tone: 'green'},
};

export function actionLabel(order: Order) {
  if (order.status === Status.IN_PROGRESS) return order.current_step.sequence_number === 5 ? 'Dispatch UDI' : 'Advance Step';
  if (order.status === Status.ON_HOLD) return 'Resolve Hold';
  if (order.status === Status.QUEUED) return 'Start Step';
  return 'View Audit';
}

export function Badge({children, tone = 'neutral', dot}: {children: React.ReactNode; tone?: string; dot?: boolean}) {
  return <span className={`badge badge-${tone}`}>{dot && <i />}{children}</span>;
}

export function StatusBadge({status, dot}: {status: Status; dot?: boolean}) {
  const {label, tone} = statusStyles[status];
  return <Badge tone={tone} dot={dot}>{label}</Badge>;
}

export function amount(value: Quantity, unit: Unit) {
  const number = Number(value);
  return `${number.toLocaleString('en-US', {minimumFractionDigits: unit === 'hrs' ? 1 : 0, maximumFractionDigits: 2})}${unit === 'hrs' ? 'h' : unit === 'units' ? (number === 1 ? ' unit' : ' units') : unit}`;
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false});
export const ictTime = (value: string) => `${timeFormatter.format(new Date(value))} ICT`;

const minute = () => Math.floor(Date.now() / 60000);
const serverMinute = () => 0;
const subscribers = new Set<() => void>();
let clock: ReturnType<typeof setInterval> | undefined;
function subscribe(callback: () => void) {
  subscribers.add(callback);
  clock ??= setInterval(() => subscribers.forEach(listener => listener()), 1000);
  return () => {
    subscribers.delete(callback);
    if (!subscribers.size) {
      clearInterval(clock);
      clock = undefined;
    }
  };
}
export function Elapsed({order}: {order: Order}) {
  const now = useSyncExternalStore(subscribe, minute, serverMinute);
  const queued = order.status === Status.QUEUED;
  const execution = order.current_execution;
  const timestamp = queued ? execution?.queued_at : execution?.started_at;
  if (!timestamp || order.status === Status.DISPATCHED) return <>—</>;
  const elapsed = now ? Math.max(0, now - Math.floor(Date.parse(timestamp) / 60000)) : 0;
  return <span className="mono whitespace-nowrap">{queued && 'Queue '}{now ? `${String(Math.floor(elapsed / 60)).padStart(2, '0')}h ${String(elapsed % 60).padStart(2, '0')}m` : '—h —m'}</span>;
}

export function PageHeading({title, subtitle, children}: {title: string; subtitle: string; children?: React.ReactNode}) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{children}</div>;
}

export function QueryMessage({error, retry}: {error: Error | null; retry: () => void}) {
  return <div className="panel query-message" role={error ? 'alert' : 'status'}>
    {error ? <>{error.message} <Button variant="outline" size="small" onClick={retry}>Retry</Button></> : 'Loading manufacturing data…'}
  </div>;
}

export function AllocationBar({pool}: {pool: Pool}) {
  const segments = [
    ['consumed', pool.consumed_quantity], ['reserved', pool.reserved_quantity], ['available', pool.unreserved_available],
  ] as const;
  return <div className="allocation" role="img" aria-label={segments.map(([key, quantity]) => `${amount(quantity, pool.unit)} ${key}`).join(', ')}>
    {segments.map(([key, quantity]) =>
      <span className={key} key={key} style={{width: `${pool.total_capacity ? Number(quantity) / Number(pool.total_capacity) * 100 : 0}%`}} />)}
  </div>;
}

export function AllocationLegend() {
  return <div className="allocation-legend">
    <span><i className="consumed" />Cumulative Consumed</span>
    <span><i className="reserved" />Reserved by Active Steps</span>
    <span><i className="available" />Unreserved Available</span>
  </div>;
}
