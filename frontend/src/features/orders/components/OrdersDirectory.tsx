'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import {
  implants,
  Status,
  type Order,
  type OrdersPage,
} from '@/services/order/interface';
import { materialShortNames } from '@/services/resource/interface';
import type { Filters } from '@/services/shared/interface';
import { useOrdersQuery } from '@/services/order/query/useOrdersQuery';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import {
  actionLabel,
  amount,
  Elapsed,
  PageHeading,
  QueryMessage,
  StatusBadge,
} from '@/components/ui/mes';

const tabs = [
  ['', 'All', 'all'],
  [Status.IN_PROGRESS, 'In Progress', 'in_progress'],
  [Status.ON_HOLD, 'Quality Hold', 'hold'],
  [Status.QUEUED, 'Queued', 'queued'],
  [Status.DISPATCHED, 'Dispatched', 'dispatched'],
] as const;

interface OrderMaterialProps {
  order: Order;
}

function OrderMaterial({ order }: OrderMaterialProps) {
  const deficit = order.current_execution?.requirements?.find(
    (row) => Number(row.deficit) > 0
  );
  const material =
    materialShortNames[
      deficit?.resource_code ??
        (order.implant_category === 'CRANIAL_PEEK'
          ? 'PEEK_FILAMENT'
          : 'TI_POWDER')
    ];
  const cad = order.current_step.sequence_number === 1;
  const priority =
    order.priority === 'URGENT'
      ? 'Urgent Surgery'
      : cad
        ? 'Standard Queue'
        : 'Standard';
  const detail = deficit
    ? `Stock Lock (−${amount(deficit.deficit, deficit.unit)} Deficit)`
    : order.udi_code ||
      (order.status === Status.QUEUED && cad
        ? 'Step 1: Digital CAD'
        : priority);
  return (
    <>
      <span className="order-implant-name">{order.implant_name}</span>
      <small className={`cell-note mono ${deficit ? 'text-danger' : ''}`}>
        {material} · {detail}
      </small>
    </>
  );
}

interface OrderStageProps {
  order: Order;
}

function OrderStage({ order }: OrderStageProps) {
  const execution = order.current_execution;
  const stageColors: Record<number, string> = {
    1: 'muted',
    2: 'text-primary',
    3: 'text-violet',
    4: 'text-warning',
    5: 'text-success',
  };
  const stageColor =
    order.status === Status.QUEUED
      ? 'muted'
      : order.status === Status.ON_HOLD
        ? 'text-warning'
        : stageColors[order.current_step.sequence_number];
  return (
    <>
      <strong className={stageColor}>
        Step {order.current_step.sequence_number}:{' '}
        {order.status === Status.DISPATCHED
          ? 'Completed'
          : order.current_step.sequence_number === 3
            ? 'Post-Processing'
            : order.current_step.name}
      </strong>
      <small className="cell-note mono">
        {order.status === Status.DISPATCHED ? (
          `Signed off · ${order.hospital_code}`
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

function OrdersDirectoryTable({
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
            className="order-link mono"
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
          <small className="mono whitespace-nowrap">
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
            className={`mono whitespace-nowrap ${order.overdue ? 'text-danger' : ''}`}
          >
            {order.target_delivery_date}
            {order.overdue && (
              <small className="cell-note text-danger">Overdue</small>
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
      data={data.results}
      columns={columns}
      sorting={sorting}
      onSortingChange={setSorting}
    />
  );
}

interface OrdersDirectoryProps {
  initialSearch: string;
}

export function OrdersDirectory({ initialSearch }: OrdersDirectoryProps) {
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState('');
  const [step, setStep] = useState('');
  const [implant, setImplant] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [page, setPage] = useState(1);
  const sorted = sorting[0];
  const filters: Filters = {
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
    ...(step ? { step } : {}),
    ...(implant ? { implant_category: implant } : {}),
    ...(sorted ? { ordering: `${sorted.desc ? '-' : ''}${sorted.id}` } : {}),
    ...(page > 1 ? { page } : {}),
  };
  const query = useOrdersQuery(filters);
  const data = query.data;

  const updateSorting: typeof setSorting = (next) => {
    setSorting(next);
    setPage(1);
  };

  return (
    <div className="page orders-page">
      <PageHeading
        title="Orders Directory"
        subtitle="Complete manufacturing order registry across active, held, queued, and dispatched implants."
      >
        {data && (
          <small className="mono whitespace-nowrap">
            Showing {data.results.length} of {data.count} orders
          </small>
        )}
      </PageHeading>
      <section className="panel order-filters" aria-label="Order filters">
        <div className="quick-filters facet-filters">
          {tabs.map(([value, label, facet]) => (
            <button
              key={facet}
              aria-pressed={status === value}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {label}
              {data && ` (${data.facets[facet]})`}
            </button>
          ))}
        </div>
        <div className="filter-control order-step-filter">
          Step
          <SelectControl
            aria-label="Filter orders by step"
            value={step || 'all'}
            onValueChange={(value) => {
              setStep(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Steps' },
              ...[1, 2, 3, 4, 5].map((number) => ({
                value: String(number),
                label: `Step ${number}`,
              })),
            ]}
          />
        </div>
        <div className="filter-control order-implant-filter">
          Implant Category
          <SelectControl
            aria-label="Filter orders by implant category"
            value={implant || 'all'}
            onValueChange={(value) => {
              setImplant(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Categories' },
              ...Object.entries(implants).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </div>
        {initialSearch && (
          <label className="search-field inline-search">
            <Search size={15} />
            <Input
              type="search"
              aria-label="Filter orders by search"
              maxLength={100}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
        )}
      </section>
      {data ? (
        <section aria-busy={query.isFetching}>
          <OrdersDirectoryTable
            data={data}
            sorting={sorting}
            setSorting={updateSorting}
          />
          <Pagination
            page={data.page}
            pageCount={data.page_count}
            count={data.count}
            busy={query.isPlaceholderData}
            onPage={setPage}
          />
        </section>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
