import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { Status, type Order } from '@/services/order/interface';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import { actionLabel, Badge, Elapsed, stageTone } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

interface DashboardLiveOrdersTableProps {
  orders: Order[];
}

export function DashboardLiveOrdersTable({
  orders,
}: DashboardLiveOrdersTableProps) {
  const [filter, setFilter] = useState('all');
  const open = useOpenOrder();
  const visible = orders.filter(
    (order) =>
      filter === 'all' ||
      (filter === 'urgent'
        ? order.priority === 'URGENT'
        : order.status === Status.ON_HOLD)
  );
  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'order_code',
        header: 'Order ID',
        cell: ({ row }) => (
          <button
            className="order-link hover:underline [td_&]:whitespace-nowrap text-[12px] font-semibold font-mono"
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
          <small className="font-mono whitespace-nowrap">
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
            aria-label={actionLabel(row.original)}
            onClick={() => open(row.original.order_code)}
          >
            <ArrowRight size={14} aria-hidden="true" />
          </Button>
        ),
      },
    ],
    [open]
  );

  return (
    <section
      className={cn(
        'min-w-0',
        '[&_table]:min-w-[644px] [&_td:last-child]:text-center [&_td:last-child]:w-[38px]',
        '[&_.button-small]:px-[5px] [&_td:nth-child(3)]:min-w-[115px]'
      )}
    >
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <h2>Live Manufacturing Orders</h2>
        <div
          className={cn(
            'flex flex-wrap gap-1',
            '[&_button]:py-1 [&_button]:px-2 [&_button]:min-h-[26px] [&_button]:rounded-md',
            '[&_button]:bg-white [&_button]:border [&_button]:border-line [&_button]:whitespace-nowrap',
            '[&_button]:text-xs/4 [&_button]:text-[#334155] [&_button]:font-[550]',
            "[&_button:hover]:border-[#7dd3fc] [&_button[aria-pressed='true']]:bg-[#dceffb]",
            "[&_button[aria-pressed='true']]:border-[#dceffb] [&_button[aria-pressed='true']]:text-[#0c4a6e]"
          )}
        >
          {[
            ['all', `All (${orders.length})`],
            ['urgent', 'Urgent Surgery'],
            ['hold', 'Quality Hold'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <DataTable
        columns={columns}
        data={visible}
        label="Live Manufacturing Orders"
      />
    </section>
  );
}
