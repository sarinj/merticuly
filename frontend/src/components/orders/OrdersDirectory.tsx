'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
import { implants, Status, type Filters, type Order, type OrdersPage } from '@/lib/api/types';
import { useOrders } from '@/lib/hooks/use-mes-queries';
import { useOpenOrder } from '@/components/layout/order-overlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import { actionLabel, amount, Elapsed, PageHeading, QueryMessage, StatusBadge } from '@/components/ui/mes';

const tabs = [
  ['', 'All', 'all'], [Status.IN_PROGRESS, 'In Progress', 'in_progress'],
  [Status.ON_HOLD, 'Quality Hold', 'hold'], [Status.QUEUED, 'Queued', 'queued'], [Status.DISPATCHED, 'Dispatched', 'dispatched'],
] as const;

function OrderTrace({order}: {order: Order}) {
  const deficit = order.current_execution?.requirements?.find(row => Number(row.deficit) > 0);
  const material = order.implant_category === 'CRANIAL_PEEK' ? 'PEEK' : 'Ti-6Al-4V';
  const lots = order.current_execution?.requirements?.flatMap(row => Object.keys(row.reserved_lots)) ?? [];
  const traceLot = lots.length === 1 ? lots[0] : lots.length > 1 ? `${lots.length} reserved lots` : null;
  const trace = order.udi_code || (order.status === Status.IN_PROGRESS && [2, 5].includes(order.current_step.sequence_number) && traceLot) || order.active_material_lot ||
    (order.status === Status.QUEUED && order.current_step.sequence_number === 1 ? 'Step 1: Digital CAD' : null) ||
    (order.priority === 'URGENT' ? 'Urgent Surgery' : 'Standard Queue');
  return <>{order.implant_name}<small className={`cell-note mono ${deficit ? 'text-danger' : ''}`}>{material} · {deficit ?
    `Stock Lock (−${amount(deficit.deficit, deficit.unit)} Deficit)` : trace}</small></>;
}

function OrderStage({order}: {order: Order}) {
  const execution = order.current_execution;
  const stageColors: Record<number, string> = {1: 'muted', 2: 'text-primary', 3: 'text-violet', 4: 'text-warning', 5: 'text-success'};
  const stageColor = order.status === Status.QUEUED ? 'muted' : order.status === Status.ON_HOLD ? 'text-warning' :
    stageColors[order.current_step.sequence_number];
  return <>
    <strong className={stageColor}>
      Step {order.current_step.sequence_number}: {order.status === Status.DISPATCHED ? 'Completed' : order.current_step.sequence_number === 3 ? 'Post-Processing' : order.current_step.name}
    </strong>
    <small className="cell-note mono">{order.status === Status.DISPATCHED ? `Signed off · ${order.hospital_code}` : <>
      {execution?.station_code && `${execution.station_code} · `}{execution?.hold_reason || <Elapsed order={order} />}
    </>}</small>
  </>;
}

interface OrdersDirectoryTableProps {
  data: OrdersPage;
  sorting: SortingState;
  setSorting: React.Dispatch<React.SetStateAction<SortingState>>;
}

function OrdersDirectoryTable({data, sorting, setSorting}: OrdersDirectoryTableProps) {
  const open = useOpenOrder();
  const columns = useMemo<ColumnDef<Order>[]>(() => [
    {accessorKey: 'order_code', header: 'Order ID', cell: ({row}) => <button className="order-link mono" onClick={() => open(row.original.order_code)}>{row.original.order_code}</button>},
    {accessorKey: 'case_reference', header: 'Case Ref', cell: ({row}) => <small className="mono whitespace-nowrap">{row.original.case_reference}</small>},
    {accessorKey: 'implant_category', header: 'Implant Category & Trace', cell: ({row}) => <OrderTrace order={row.original} />},
    {id: 'current_step__sequence_number', accessorFn: order => order.current_step.sequence_number, header: 'Current Step', cell: ({row}) => <OrderStage order={row.original} />},
    {accessorKey: 'status', header: 'Status', cell: ({row}) => <StatusBadge status={row.original.status} />},
    {accessorKey: 'target_delivery_date', header: 'Due Date', cell: ({row: {original: order}}) => <time dateTime={order.target_delivery_date}
      className={`mono whitespace-nowrap ${order.overdue ? 'text-danger' : ''}`}>{order.target_delivery_date}{order.overdue && <small className="cell-note text-danger">Overdue</small>}</time>},
    {id: 'action', header: 'Action', enableSorting: false, cell: ({row: {original: order}}) =>
      <Button size="small" variant={order.status === Status.ON_HOLD ? 'warning' : 'outline'} onClick={() => open(order.order_code)}>{actionLabel(order)} <ArrowRight size={14} /></Button>},
  ], [open]);

  return <DataTable label="Orders Directory" data={data.results} columns={columns} sorting={sorting} onSortingChange={setSorting} />;
}

export function OrdersDirectory({initialSearch}: {initialSearch: string}) {
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState('');
  const [step, setStep] = useState('');
  const [implant, setImplant] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [page, setPage] = useState(1);
  const sorted = sorting[0];
  const filters: Filters = {
    ...(search.trim() ? {search: search.trim()} : {}), ...(status ? {status} : {}),
    ...(step ? {step} : {}), ...(implant ? {implant_category: implant} : {}),
    ...(sorted ? {ordering: `${sorted.desc ? '-' : ''}${sorted.id}`} : {}), ...(page > 1 ? {page} : {}),
  };
  const query = useOrders(filters);
  const data = query.data;

  const updateSorting: typeof setSorting = next => {
    setSorting(next);
    setPage(1);
  };

  return <div className="page orders-page">
    <PageHeading title="Orders Directory" subtitle="Manufacturing order registry for active, held, queued, and dispatched implants.">
      {data && <small className="mono whitespace-nowrap">Showing {data.results.length} of {data.count} orders</small>}
    </PageHeading>
    <section className="panel order-filters" aria-label="Order filters">
      <div className="quick-filters facet-filters">
        {tabs.map(([value, label, facet]) => <button key={facet} aria-pressed={status === value} onClick={() => {
          setStatus(value);
          setPage(1);
        }}>{label}{data && ` (${data.facets[facet]})`}</button>)}
      </div>
      <div className="filter-control">Step
        <SelectControl aria-label="Filter orders by step" value={step || 'all'}
          onValueChange={value => {setStep(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Steps'}, ...[1, 2, 3, 4, 5].map(number => ({value: String(number), label: `Step ${number}`}))]} />
      </div>
      <div className="filter-control">Implant Category
        <SelectControl aria-label="Filter orders by implant category" value={implant || 'all'}
          onValueChange={value => {setImplant(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Categories'}, ...Object.entries(implants).map(([value, label]) => ({value, label}))]} />
      </div>
      {initialSearch && <label className="search-field inline-search"><Search size={15} /><Input type="search" aria-label="Filter orders by search" maxLength={100}
        value={search} onChange={event => {setSearch(event.target.value); setPage(1);}} /></label>}
    </section>
    {data ? <section aria-busy={query.isFetching}>
      <OrdersDirectoryTable data={data} sorting={sorting} setSorting={updateSorting} />
      <Pagination page={data.page} pageCount={data.page_count} count={data.count} busy={query.isPlaceholderData} onPage={setPage} />
    </section> : <QueryMessage error={query.error} retry={() => void query.refetch()} />}
  </div>;
}
