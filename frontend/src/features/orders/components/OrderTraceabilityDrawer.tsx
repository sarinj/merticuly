'use client';

import { useOrderDetailQuery } from '@/services/order/query/useOrderDetailQuery';
import { Overlay } from '@/components/ui/dialog';
import { Badge, QueryMessage, StatusBadge } from '@/components/ui/mes';
import { Traceability } from './Traceability';

interface OrderTraceabilityDrawerProps {
  code: string;
  close: () => void;
}

export function OrderTraceabilityDrawer({
  code,
  close,
}: OrderTraceabilityDrawerProps) {
  const query = useOrderDetailQuery(code);
  const order = query.data;
  return (
    <Overlay
      drawer
      close={close}
      title={
        <span className="flex items-center flex-wrap gap-2">
          <span className="font-mono">{code}</span>
          {order && <StatusBadge status={order.status} />}
          {order && (
            <Badge tone={order.priority === 'URGENT' ? 'red' : 'neutral'}>
              {order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard'}
            </Badge>
          )}
        </span>
      }
      description={
        order ? (
          <>
            {order.implant_name} ·{' '}
            <span className="font-mono [overflow-wrap:anywhere]">
              {order.case_reference}
            </span>
          </>
        ) : undefined
      }
    >
      {order ? (
        <Traceability order={order} />
      ) : (
        <div className="p-6 mobile:p-4">
          <QueryMessage
            error={query.error}
            retry={() => void query.refetch()}
          />
        </div>
      )}
    </Overlay>
  );
}
