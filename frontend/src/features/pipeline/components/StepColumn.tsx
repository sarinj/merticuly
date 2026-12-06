import { ChevronRight } from 'lucide-react';
import type { FloorStep } from '@/services/pipeline/interface';
import { Badge } from '@/components/ui/mes';
import { PipelineOrder } from './PipelineOrder';
import { cn } from '@/lib/utils';

interface StepColumnProps {
  step: FloorStep;
  last: boolean;
}

export function StepColumn({ step, last }: StepColumnProps) {
  const bottleneck = step.is_bottleneck;
  const zoneHeadingClass = cn(
    'flex justify-between gap-2 px-0.5 text-[11px] font-medium uppercase text-muted',
    bottleneck && 'text-danger'
  );

  return (
    <section
      id={step.code}
      className={cn(
        'flex min-h-[585px] min-w-0 flex-col rounded-xl border border-line bg-white',
        bottleneck && 'border-[color:var(--bottleneck-border)] bg-[#ffe4e640]'
      )}
    >
      <header
        className={cn(
          'relative min-h-[98px] border-b border-line p-4',
          bottleneck && 'border-[color:var(--bottleneck-divider)]'
        )}
      >
        <h2 className={cn('mb-1 text-[14px]', bottleneck && 'text-danger')}>
          {step.sequence_number}.{' '}
          {step.sequence_number === 3 ? 'Post-Processing' : step.name}
        </h2>
        <small
          className={cn(
            'font-mono',
            bottleneck
              ? 'text-danger'
              : step.hold_count
                ? 'text-warning'
                : step.sequence_number === 3
                  ? 'text-[#6d28d9]'
                  : step.sequence_number === 1
                    ? 'text-muted'
                    : 'text-success'
          )}
        >
          {step.occupied_stations.length} / {step.max_concurrent_capacity}{' '}
          Stations {step.hold_count ? 'Occupied' : 'Active'}
        </small>
        <div
          className={cn(
            'mt-1',
            bottleneck && '[&_.badge-red]:bg-rose-600 [&_.badge-red]:text-white'
          )}
        >
          <Badge
            tone={bottleneck ? 'red' : step.hold_count ? 'amber' : 'neutral'}
          >
            {step.hold_count ? `${step.hold_count} Hold · ` : ''}+
            {step.queued_orders.length} Queued
          </Badge>
        </div>
        {!last && (
          <span
            className="absolute z-[1] grid place-items-center right-[-14px] top-5 border border-line rounded-[50%] text-[#64748b] bg-white w-6 h-6"
            aria-hidden="true"
          >
            <ChevronRight size={14} />
          </span>
        )}
      </header>
      <div className="grid gap-2 p-2 flex-1 content-start">
        <h3 className={zoneHeadingClass}>
          Station Slots{' '}
          <span className="font-mono">
            {step.hold_count > 0
              ? `${step.hold_count} Hold`
              : step.occupied_stations.length}
          </span>
        </h3>
        {step.active_orders.map((order) => (
          <PipelineOrder
            key={order.order_code}
            order={order}
            stationDown={step.down_stations.includes(
              order.current_execution?.station_code ?? ''
            )}
          />
        ))}
        {step.available_stations.map((station) => (
          <div
            className={cn(
              '[&_i]:w-1.5 [&_i]:h-1.5 [&_i]:rounded-[50%] [&_i]:bg-current [&_i]:text-[#cbd5e1]',
              'flex justify-between items-center gap-1 border border-dashed border-[#cbd5e1] bg-surface rounded-lg',
              'text-muted p-2 text-[12px]',
              '[&>span]:flex [&>span]:items-center [&>span]:gap-1.5'
            )}
            key={station}
          >
            <span>
              <i />
              {station}
            </span>
            <small className="font-mono">
              {step.hold_count ? 'Standby' : 'Available'}
            </small>
          </div>
        ))}
        {step.down_stations
          .filter((station) => !step.occupied_stations.includes(station))
          .map((station) => (
            <div
              className={cn(
                '[&_i]:w-1.5 [&_i]:h-1.5 [&_i]:rounded-[50%] [&_i]:bg-current [&_i]:text-[#cbd5e1]',
                'flex justify-between items-center gap-1 border border-dashed border-[#cbd5e1] bg-surface rounded-lg',
                'text-muted p-2 text-[12px]',
                '[&>span]:flex [&>span]:items-center [&>span]:gap-1.5',
                '!text-danger'
              )}
              key={station}
            >
              <span>
                <i />
                {station}
              </span>
              <small className="font-mono">Down</small>
            </div>
          ))}
      </div>
      <div
        className={cn(
          'grid gap-2 rounded-b-[11px] border-t border-line bg-[#f8fafcb2] p-2',
          bottleneck &&
            'border-[color:var(--bottleneck-divider)] bg-[#ffe4e633]'
        )}
      >
        <h3 className={zoneHeadingClass}>
          Waiting in Queue{' '}
          <span className="font-mono">{step.queued_orders.length}</span>
        </h3>
        {step.queued_orders.length > 0 ? (
          step.queued_orders.map((order) => (
            <PipelineOrder key={order.order_code} order={order} />
          ))
        ) : (
          <p className="grid place-items-center min-h-[34px] border border-dashed border-line rounded-lg bg-white text-muted text-[12px]">
            No orders waiting
          </p>
        )}
      </div>
    </section>
  );
}
