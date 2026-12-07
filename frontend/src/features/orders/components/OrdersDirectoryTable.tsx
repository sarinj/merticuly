import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import {
  Status,
  type Order,
  type OrdersPage,
} from '@/services/order/interface';
import { materialShortName } from '@/services/resource/interface';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import { actionLabel, amount, Elapsed, StatusBadge } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

const priorityDetails = {
  URGENT: { cad: 'Urgent Surgery', other: 'Urgent Surgery' },
  STANDARD: { cad: 'Standard Queue', other: 'Standard' },
} satisfies Record<Order['priority'], { cad: string; other: string }>;

const cadStatusDetails = new Map<Status, string>([
  [Status.QUEUED, 'Step 1: Digital CAD'],
]);

const stageByStep = new Map<number, { color: string; label?: string }>([
  [1, { color: 'text-muted' }],
  [2, { color: 'text-primary' }],
  [3, { color: 'text-[#6d28d9]', label: 'Post-Processing' }],
  [4, { color: 'text-warning' }],
  [5, { color: 'text-success' }],
]);

const stageByStatus = new Map<Status, { color?: string; label?: string }>([
  [Status.QUEUED, { color: 'text-muted' }],
  [Status.ON_HOLD, { color: 'text-warning' }],
  [Status.DISPATCHED, { label: 'Completed' }],
]);

interface OrderMaterialProps {
  order: Order;
}

function OrderMaterial({ order }: OrderMaterialProps) {
  const deficit = order.current_execution?.requirements?.find(
    (row) => Number(row.deficit) > 0
  );
  const material = deficit?.name ?? order.primary_material_name;
  const cad = order.current_step.sequence_number === 1;
  const priority = priorityDetails[order.priority] ?? priorityDetails.STANDARD;
  const priorityDetail = cad ? priority.cad : priority.other;
  const detail = deficit
    ? `Stock Lock (−${amount(deficit.deficit, deficit.unit)} Deficit)`
    : order.udi_code ||
      (cad && cadStatusDetails.get(order.status)) ||
      priorityDetail;
  return (
    <>
      <span className="text-[14px] leading-[18px]">{order.implant_name}</span>
      <small
        className={cn('block leading-4 font-mono', deficit && 'text-danger')}
      >
        {material && `${materialShortName(material)} · `}
        {detail}
      </small>
    </>
  );
}

interface OrderStageProps {
  order: Order;
}

function OrderStage({ order }: OrderStageProps) {
  const execution = order.current_execution;
  const step = order.current_step;
  const stepDisplay = stageByStep.get(step.sequence_number);
  const statusDisplay = stageByStatus.get(order.status);
  return (
    <>
      <strong className={statusDisplay?.color ?? stepDisplay?.color}>
        Step {step.sequence_number}:{' '}
        {statusDisplay?.label ?? stepDisplay?.label ?? step.name}
      </strong>
      <small className="block leading-4 font-mono">
        {order.status === Status.DISPATCHED ? (
          <span className="[overflow-wrap:anywhere]">
            Signed off · {order.hospital_code}
          </span>
        ) : (
          <>
            {execution?.station_code && `${execution.station_code} · `}
            {execution?.hold_reason || <Elapsed order={order} />}
          </>
        )}
      </small>
    </>
  );
}

interface OrdersDirectoryTableProps {
  data: OrdersPage;
  sorting: SortingState;
  setSorting: React.Dispatch<React.SetStateAction<SortingState>>;
}

export function OrdersDirectoryTable({
  data,
  sorting,
  setSorting,
}: OrdersDirectoryTableProps) {
  const open = useOpenOrder();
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
          <small
            className="block truncate font-mono"
            title={row.original.case_reference}
          >
            {row.original.case_reference}
          </small>
        ),
      },
      {
        accessorKey: 'implant_category',
        header: 'Implant Category & Material',
        cell: ({ row }) => <OrderMaterial order={row.original} />,
      },
      {
        id: 'current_step__sequence_number',
        accessorFn: (order) => order.current_step.sequence_number,
        header: 'Current Step',
        cell: ({ row }) => <OrderStage order={row.original} />,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'target_delivery_date',
        header: 'Due Date',
        cell: ({ row: { original: order } }) => (
          <time
            dateTime={order.target_delivery_date}
            className={cn(
              'font-mono whitespace-nowrap',
              order.overdue && 'text-danger'
            )}
          >
            {order.target_delivery_date}
            {order.overdue && (
              <small className="block leading-4 text-danger">Overdue</small>
            )}
          </time>
        ),
      },
      {
        id: 'action',
        header: 'Action',
        enableSorting: false,
        cell: ({ row: { original: order } }) => (
          <Button
            size="small"
            variant={order.status === Status.ON_HOLD ? 'warning' : 'outline'}
            onClick={() => open(order.order_code)}
          >
            {actionLabel(order)} <ArrowRight size={14} />
          </Button>
        ),
      },
    ],
    [open]
  );

  return (
    <DataTable
      label="Orders Directory"
      tableClassName={cn(
        'min-w-[944px] table-fixed mobile:min-w-[920px]',
        '[&_td]:py-2 [&_td]:text-[13px] [&_td_strong]:font-semibold',
        '[&_td:last-child]:text-right [&_th:last-child]:text-right',
        '[&_th:nth-child(1)]:w-[11.5%] [&_th:nth-child(2)]:w-[10%] [&_th:nth-child(3)]:w-[26.5%]',
        '[&_th:nth-child(4)]:w-[18.2%] [&_th:nth-child(5)]:w-[10.7%] [&_th:nth-child(6)]:w-[9.1%]',
        '[&_th:nth-child(7)]:w-[14%] [&_.sort-button_svg]:opacity-0',
        '[&_.sort-button:is(:hover,:focus-visible)_svg]:opacity-[0.65]',
        '[&_th[aria-sort]_.sort-button_svg]:opacity-[0.65]'
      )}
      data={data.results}
      columns={columns}
      sorting={sorting}
      onSortingChange={setSorting}
    />
  );
}
