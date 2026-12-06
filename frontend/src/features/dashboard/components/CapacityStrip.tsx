import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { FloorStep } from '@/services/pipeline/interface';
import { cn } from '@/lib/utils';

interface CapacityStripProps {
  steps: FloorStep[];
}

export function CapacityStrip({ steps }: CapacityStripProps) {
  return (
    <section>
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <h2>5-Step Sequential Pipeline Capacity</h2>
        <Link
          className="inline-flex items-center gap-1.5 text-primary font-[650] text-[12px] whitespace-nowrap hover:underline"
          href="/pipeline"
        >
          Open Process Board <ArrowRight size={15} />
        </Link>
      </div>
      <div className="grid gap-2 grid-cols-[repeat(5,_minmax(0,_1fr))] mobile:grid-cols-[repeat(auto-fit,_minmax(145px,_1fr))]">
        {steps.map((step) => {
          const occupied = step.occupied_stations.length;
          const hasHold = step.hold_count > 0;
          return (
            <Link
              href={`/pipeline#${step.code}`}
              className={cn(
                'bg-white border border-line rounded-lg min-w-[0] block py-[15px] px-4 min-h-[106px] text-primary',
                '[&_strong]:block [&_strong]:text-ink [&_strong]:text-[14px] [&_strong]:font-semibold',
                '[&>small]:block [&>small]:text-slate-700 [&>small]:mt-[7px] compact:p-3',
                !step.is_bottleneck && 'hover:border-medical-cyan',
                !step.is_bottleneck &&
                  !hasHold &&
                  'first:text-muted [&:nth-child(3)]:text-violet-700 [&:nth-child(5)]:text-success',
                step.is_bottleneck &&
                  'border-rose-300 text-danger [&>small]:text-danger',
                hasHold && 'text-warning [&>small]:text-warning'
              )}
              key={step.code}
            >
              <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
                <small>STEP {step.sequence_number}</small>
                <span className="font-mono">{step.active_count}</span>
              </div>
              <strong>
                {step.sequence_number === 3 ? 'Post-Processing' : step.name}
              </strong>
              <div className="mt-[7px] h-1.5 overflow-hidden rounded-md bg-[#eff4f9]">
                <i
                  className={cn(
                    'block h-full rounded-md bg-medical-cyan',
                    !step.is_bottleneck &&
                      !hasHold &&
                      '[a:first-child_&]:bg-slate-600 [a:nth-child(3)_&]:bg-violet-600 [a:nth-child(5)_&]:bg-emerald-600',
                    step.is_bottleneck && 'bg-rose-600',
                    hasHold && 'bg-amber-500'
                  )}
                  style={{
                    width: `${step.max_concurrent_capacity ? (occupied / step.max_concurrent_capacity) * 100 : 0}%`,
                  }}
                />
              </div>
              <small className="font-mono">
                {occupied}/{step.max_concurrent_capacity}{' '}
                {step.hold_count ? 'Occupied' : 'Active'} ·{' '}
                {step.hold_count ? `${step.hold_count} Hold` : ''}
                {(!step.hold_count || step.queued_orders.length > 0) &&
                  `${step.hold_count ? ' · ' : ''}+${step.queued_orders.length} Queued`}
              </small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
