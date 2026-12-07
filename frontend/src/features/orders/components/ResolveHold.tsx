import { useState } from 'react';
import { CirclePause } from 'lucide-react';
import type { Execution, OrderDetail } from '@/services/order/interface';
import type { Resolution } from '@/services/order/orderApi';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HoldSignoffForm } from './HoldSignoffForm';

interface ResolveHoldProps {
  order: OrderDetail;
  execution: Execution;
  holdId: number;
}

export function ResolveHold({ order, execution, holdId }: ResolveHoldProps) {
  const [action, setAction] = useState<Resolution['action'] | null>(null);
  return (
    <section
      className={cn(
        'grid gap-3 p-4 border rounded-lg bg-surface',
        '[&_h3]:text-[16px] [&_.section-heading>span]:text-[11px] [&_form>.button]:w-full',
        'border-[#fbbf24]'
      )}
    >
      <h3>Resolve Quality Hold</h3>
      <div
        className={cn(
          'flex items-start gap-2 rounded-md py-[9px] px-2.5 text-[12px]',
          "[&[role='alert']]:block [&_svg]:shrink-0 [&.danger]:bg-red-soft [&.danger]:text-danger",
          '[&.warning]:bg-amber-soft [&.warning]:text-warning',
          'warning'
        )}
      >
        <CirclePause size={17} />
        {execution.hold_reason} · Logged by {execution.held_by_operator}
      </div>
      <p className="text-muted">
        A QA reviewer must sign off to release the station and material hold or
        resume work.
      </p>
      {action ? (
        <HoldSignoffForm
          action={action}
          order={order}
          executionId={execution.id}
          holdId={holdId}
          cancel={() => setAction(null)}
        />
      ) : (
        <div className="grid gap-3.5">
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setAction('RESUME')}>
              Resume Current Step
            </Button>
            {order.current_step.sequence_number > 1 && (
              <Button variant="warning" onClick={() => setAction('REWORK')}>
                Send Back to Rework
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
