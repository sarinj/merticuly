import Image from 'next/image';
import Link from 'next/link';
import type { FloorStep } from '@/services/pipeline/interface';
import { cn } from '@/lib/utils';

interface CapacityStripProps {
  steps: FloorStep[];
}

const stepColors: Record<string, string> = {
  'cad-design': 'text-slate-700 [&_i]:bg-slate-600',
  'post-process': 'text-violet-700 [&_i]:bg-violet-600',
  'qc-inspection': 'text-amber-700 [&_i]:bg-amber-500',
  'udi-packaging': 'text-emerald-800 [&_i]:bg-emerald-600',
};

const stepLabels: Record<string, string> = {
  'post-process': 'Post-Processing',
  'qc-inspection': 'QC Inspection',
};

export function CapacityStrip({ steps }: CapacityStripProps) {
  return (
    <section
      aria-labelledby="dashboard-capacity-heading"
      className="grid min-w-0 gap-2"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2
          id="dashboard-capacity-heading"
          className="text-base/6 tracking-normal"
        >
          5-Step Sequential Pipeline Capacity
        </h2>
        <Link
          className="inline-flex items-center gap-1 text-xs/4 font-semibold tracking-[0.2px] text-primary hover:underline"
          href="/pipeline"
        >
          Open Process Board
          <Image
            src="/figma/dashboard/open-board.svg"
            width={16}
            height={16}
            alt=""
          />
        </Link>
      </header>
      <div className="grid grid-cols-5 gap-2 compact:grid-cols-[repeat(auto-fit,minmax(145px,1fr))]">
        {steps.map((step) => {
          const occupied = step.occupied_stations.length;
          const capacity = step.max_concurrent_capacity;
          const held = step.hold_count > 0;
          const queued = step.queued_orders.length;
          return (
            <Link
              href={`/pipeline#${step.code}`}
              key={step.code}
              className={cn(
                'grid min-w-0 content-start gap-2 rounded-lg border border-line bg-white p-4 text-primary hover:border-medical-cyan [&_i]:bg-medical-cyan',
                stepColors[step.code],
                {
                  'text-amber-700 [&_i]:bg-amber-500':
                    held && !step.is_bottleneck,
                  'border-rose-600/50 text-rose-800 hover:border-rose-600 [&_i]:bg-rose-600':
                    step.is_bottleneck,
                }
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="block text-[11px]/[14px] font-semibold tracking-[0.4px]">
                    STEP {step.sequence_number}
                  </span>
                  <strong className="block text-sm/5 font-semibold text-ink">
                    {stepLabels[step.code] ?? step.name}
                  </strong>
                </div>
                <span className="font-mono text-[13px]/[18px] font-medium">
                  {step.active_count}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-1.5 overflow-hidden rounded-full bg-slate-100"
              >
                <i
                  className="block h-full rounded-full"
                  style={{
                    width: `${capacity ? (occupied / capacity) * 100 : 0}%`,
                  }}
                />
              </div>
              <small
                className={cn('font-mono text-[11px]/4 font-medium', {
                  'text-muted': !held && !step.is_bottleneck,
                })}
              >
                {capacity
                  ? `${occupied}/${capacity} ${held ? 'Occupied' : 'Active'}`
                  : 'No stations'}
                {held &&
                  ` · ${step.hold_count} ${step.hold_count === 1 ? 'Hold' : 'Holds'}`}
                {(!held || queued > 0) && ` · +${queued} Queued`}
              </small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
