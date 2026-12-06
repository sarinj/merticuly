'use client';

import { usePipelineQuery } from '@/services/pipeline/query/usePipelineQuery';
import { PageHeading, QueryMessage } from '@/components/ui/mes';
import { Alerts } from './Alerts';
import { StepColumn } from './StepColumn';
import { cn } from '@/lib/utils';

export function ProductionPipeline() {
  const query = usePipelineQuery();
  const data = query.data;
  return (
    <div
      className={cn(
        'p-6 grid grid-cols-[minmax(0,_1fr)] min-w-[0] content-start',
        'mobile:py-4 mobile:px-3 mobile:gap-4',
        'gap-4 [--bottleneck-border:#e11d4880] [--bottleneck-divider:#e11d484d] [--hold-border:#f59e0b]'
      )}
    >
      <PageHeading
        title="Sequential Production Pipeline"
        subtitle="Live station slots, queued orders, and bottleneck alerts across Steps 1–5."
      />
      {data ? (
        <>
          <ul
            className={cn(
              'bg-white border border-line min-w-[0] justify-self-start flex flex-wrap gap-[6px_16px] py-[5px] px-2',
              'rounded-md text-[11px]',
              "[&_li]:inline-flex [&_li]:items-center [&_li]:gap-1.5 [&_li::before]:[content:''] [&_li::before]:w-3",
              '[&_li::before]:h-3 [&_li::before]:[border:1px_solid] [&_li::before]:rounded',
              '[&_.legend-bottleneck::before]:[border-color:var(--bottleneck-border)]',
              '[&_.legend-bottleneck::before]:bg-[#ffe4e640]',
              '[&_.legend-hold::before]:[border-color:var(--hold-border)] [&_.legend-hold::before]:bg-amber-soft',
              '[&_.legend-queue]:text-muted [&_.legend-queue::before]:border',
              '[&_.legend-queue::before]:border-dashed [&_.legend-queue::before]:border-[#cbd5e1]',
              '[&_.legend-queue::before]:bg-surface'
            )}
            aria-label="Process board border legend"
          >
            <li className="legend-bottleneck">
              Bottleneck (Urgent, Deficit, or Zero Slots)
            </li>
            <li className="legend-hold">Hold (QC / SLA)</li>
            <li className="legend-queue">Normal Queue</li>
          </ul>
          <Alerts data={data} />
          <div
            className="grid grid-cols-[repeat(5,_minmax(244px,_1fr))] gap-4 overflow-x-auto pb-2.5 scroll-smooth motion-reduce:scroll-auto"
            aria-label="Sequential process board"
          >
            {data.steps.map((step, index) => (
              <StepColumn
                key={step.code}
                step={step}
                last={index === data.steps.length - 1}
              />
            ))}
          </div>
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
