import Image from 'next/image';
import { Badge } from '@/components/ui/mes';
import type { Dashboard } from '@/services/dashboard/interface';

interface MetricsProps {
  data: Dashboard;
}

function dispatchBadge(dispatched: number, passed: number) {
  if (dispatched === 0) return <Badge>No dispatches</Badge>;
  if (passed === dispatched) return <Badge tone="green">All QC Passed</Badge>;
  return (
    <Badge tone="amber">
      {passed}/{dispatched} QC Passed
    </Badge>
  );
}

export function Metrics({ data }: MetricsProps) {
  const cards = [
    {
      label: 'Active Orders',
      icon: 'active-orders',
      count: data.active_count,
      detail: (
        <>
          <span className="text-emerald-800">
            {data.on_schedule_count} On Schedule
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-700">{data.overdue_count} Overdue</span>
        </>
      ),
    },
    {
      label: 'Urgent Surgery Cases',
      icon: 'urgent-surgery',
      count: data.urgent_case_count,
      detail: (
        <Badge tone="red" className="text-rose-800">
          Due &lt; 48h
        </Badge>
      ),
    },
    {
      label: 'Blocked / Exceptions',
      icon: 'exceptions',
      count: data.hold_count + data.stock_locked_count,
      detail: (
        <>
          <span className="text-amber-700">
            {data.hold_count} {data.hold_count === 1 ? 'Hold' : 'Holds'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-rose-600">
            {data.stock_locked_count}{' '}
            {data.stock_locked_count === 1 ? 'Stock Lock' : 'Stock Locks'}
          </span>
        </>
      ),
    },
    {
      label: 'Completed & Dispatched',
      icon: 'qc-passed',
      count: data.dispatched_count,
      detail: dispatchBadge(data.dispatched_count, data.qc_passed_count),
    },
  ];

  return (
    <section
      aria-label="Manufacturing KPIs"
      className="grid grid-cols-4 gap-4 compact:grid-cols-2 mobile:gap-2 tiny:grid-cols-1"
    >
      {cards.map(({ label, icon, count, detail }) => (
        <article
          key={label}
          className="grid min-w-0 content-between gap-2 rounded-lg border border-line bg-white p-4 mobile:p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs/4 font-semibold tracking-[0.2px] text-muted">
              {label}
            </h2>
            <Image
              src={`/figma/dashboard/${icon}.svg`}
              width={18}
              height={18}
              alt=""
              className="shrink-0"
            />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <strong className="font-mono text-[22px]/7 font-semibold tracking-[-0.2px]">
              {count}
            </strong>
            <div className="ml-auto flex flex-wrap items-baseline justify-end gap-x-1 text-right text-[11px]/[14px] font-semibold tracking-[0.4px] text-muted [&_.badge]:font-semibold">
              {detail}
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
