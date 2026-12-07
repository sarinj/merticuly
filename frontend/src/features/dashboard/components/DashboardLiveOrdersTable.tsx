import { useMemo } from 'react';
import Image from 'next/image';
import type { ColumnDef } from '@tanstack/react-table';
import { Status, type Order } from '@/services/order/interface';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import { actionLabel, Badge, Elapsed, stageTone } from '@/components/ui/mes';
import { cn } from '@/lib/utils';
import { useDashboardLiveOrders } from '../hooks/useDashboardLiveOrders';

interface DashboardLiveOrdersTableProps {
  orders: Order[];
}

const inspectionLabels: Partial<Record<Status, string>> = {
  [Status.QUEUED]: 'Inspect Order',
  [Status.ON_HOLD]: 'Inspect Hold',
};

export function DashboardLiveOrdersTable({
  orders,
}: DashboardLiveOrdersTableProps) {
  const { filter, setFilter, visible, filters } =
    useDashboardLiveOrders(orders);
  const filterLabels = {
    all: `All (${orders.length})`,
    urgent: 'Urgent Surgery',
    hold: 'Quality Hold',
  };
  const open = useOpenOrder();
  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'order_code',
        header: 'Order ID',
        cell: ({ row }) => (
          <button
            className="order-link whitespace-nowrap font-mono text-[13px]/[18px] font-medium hover:underline"
            onClick={() => open(row.original.order_code)}
          >
            {row.original.order_code}
          </button>
        ),
      },
      {
        accessorKey: 'case_reference',
        header: 'Case Ref',
        cell: ({ row }) => (
          <small
            className="block truncate font-mono"
            title={row.original.case_reference}
          >
            {row.original.case_reference}
          </small>
        ),
      },
      { accessorKey: 'implant_name', header: 'Implant Category' },
      {
        id: 'stage',
        header: 'Current Step',
        cell: ({ row: { original: order } }) => (
          <Badge
            tone={
              order.status === Status.ON_HOLD
                ? 'amber'
                : order.status === Status.QUEUED
                  ? 'neutral'
                  : stageTone(order.current_step.sequence_number)
            }
          >
            Step {order.current_step.sequence_number} ·{' '}
            {order.status === Status.QUEUED
              ? 'Queued'
              : order.current_step.short_name}
            {order.status === Status.ON_HOLD && ' Hold'}
          </Badge>
        ),
      },
      {
        accessorKey: 'priority',
        header: 'Priority',
        cell: ({ row }) => (
          <Badge tone={row.original.priority === 'URGENT' ? 'red' : 'neutral'}>
            {row.original.priority === 'URGENT' ? 'Urgent' : 'Standard'}
          </Badge>
        ),
      },
      {
        id: 'elapsed',
        header: 'Elapsed',
        cell: ({ row }) => <Elapsed order={row.original} />,
      },
      {
        id: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="small"
            className="min-h-6 gap-1 px-2 py-1 text-[11px]/[14px] font-semibold tracking-[0.4px]"
            onClick={() => open(row.original.order_code)}
          >
            {inspectionLabels[row.original.status] ?? actionLabel(row.original)}
            <Image
              src="/figma/dashboard/order-action.svg"
              width={14}
              height={14}
              alt=""
            />
          </Button>
        ),
      },
    ],
    [open]
  );

  return (
    <section
      aria-labelledby="dashboard-orders-heading"
      className="col-span-2 grid min-w-0 gap-2 compact:col-span-1"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="dashboard-orders-heading"
          className="text-base/6 tracking-normal"
        >
          Manufacturing Orders
        </h2>
        <div
          role="group"
          aria-label="Filter manufacturing orders"
          className="flex flex-wrap items-center gap-1"
        >
          {filters.map((value) => (
            <Button
              key={value}
              variant="outline"
              size="small"
              aria-pressed={filter === value}
              className={cn(
                'min-h-[26px] px-2 py-1 text-xs/4 font-semibold tracking-[0.2px] text-muted',
                {
                  'min-h-6 border-0 bg-blue-soft text-sky-900':
                    filter === value,
                }
              )}
              onClick={() => setFilter(value)}
            >
              {filterLabels[value]}
            </Button>
          ))}
        </div>
      </header>
      <DataTable
        columns={columns}
        data={visible}
        label="Manufacturing Orders"
        containerClassName="max-h-[436px] overflow-auto"
        tableClassName={cn(
          'min-w-[769px] table-fixed [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-surface [&_th]:leading-4 [&_th]:text-muted',
          '[&_th]:tracking-[0.2px] [&_th:last-child]:text-right [&_td:last-child]:text-right',
          '[&_td_.font-mono:not(.order-link)]:font-medium [&_td_.font-mono:not(.order-link)]:text-muted',
          '[&_th:nth-child(1)]:w-[14.25%] [&_th:nth-child(2)]:w-[12.38%] [&_th:nth-child(3)]:w-[15.66%]',
          '[&_th:nth-child(4)]:w-[16.4%] [&_th:nth-child(5)]:w-[11%] [&_th:nth-child(6)]:w-[13.24%]',
          '[&_td]:leading-5 [&_td_.badge]:font-semibold [&_td_.badge]:tracking-[0.4px]'
        )}
      />
    </section>
  );
}
