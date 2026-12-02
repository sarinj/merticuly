'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, PlusSquare, Search } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { type Filters, type InventoryPool, type LedgerRow, type MaterialLot, type Pool, type StepBreakdown } from '@/lib/api/types';
import { ictTimestamp } from '@/lib/ict';
import { useResourceAnalytics, useResourceLedger } from '@/lib/hooks/use-mes-queries';
import { useOpenOrder } from '@/components/layout/order-overlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import { AllocationLegend, amount, Badge, PageHeading, QueryMessage, stageTone } from '@/components/ui/mes';
import { ResourcePoolCard } from './PoolAllocation';
import { ReplenishResourceModal } from './ReplenishResourceModal';

interface MaterialRow {
  pool: InventoryPool;
  lot?: MaterialLot;
  children?: MaterialRow[];
}

const materialColumns: ColumnDef<MaterialRow>[] = [
  {id: 'material', header: 'Material / Lot', cell: ({row}) => {
    const {pool, lot} = row.original;
    if (lot) return <span className="mono material-lot-number">{lot.lot_number}</span>;
    const Icon = row.getIsExpanded() ? ChevronDown : ChevronRight;
    const active = pool.lots.filter(item => !item.closed).length;
    const summary = pool.lots.length === 1 && active ? '1 Active Lot' :
      `${pool.lots.length} ${pool.lots.length === 1 ? 'Lot' : 'Lots'} · ${active} Active`;
    return <button type="button" className="material-expand" onClick={row.getToggleExpandedHandler()} aria-expanded={row.getIsExpanded()}>
      <Icon size={15} aria-hidden="true" /><span>{pool.name}<small className="cell-note mono">{summary}</small></span>
    </button>;
  }},
  {id: 'used', header: 'Used In / Lot Status', cell: ({row: {original: {pool, lot}}}) => lot ?
    <Badge tone={lot.closed ? 'neutral' : 'green'}>{lot.closed ? 'Closed' : 'Active'}</Badge> :
    <div className="material-step-badges">{pool.steps.map(step =>
      <Badge tone={stageTone(step.sequence_number)} key={step.code}>Step {step.sequence_number} · {step.name}</Badge>)}</div>},
  {id: 'consumed', header: 'Consumed', cell: ({row: {original: {pool, lot}}}) =>
    <span className="mono whitespace-nowrap">{amount((lot ?? pool).consumed_total, pool.unit)}</span>},
  {id: 'reserved', header: 'Reserved', cell: ({row: {original: {pool, lot}}}) => {
    const balance = lot ?? pool;
    return <span className={`mono whitespace-nowrap ${balance.reserved_count ? 'text-warning' : ''}`}>
      {amount(balance.reserved_quantity, pool.unit)}{balance.reserved_count > 0 && ` (${balance.reserved_count} active)`}
    </span>;
  }},
  {id: 'available', header: 'Available', cell: ({row: {original: {pool, lot}}}) => {
    const label = amount((lot ?? pool).unreserved_available, pool.unit);
    if (!lot && pool.low_stock) return <Badge tone="red">{label} · Low</Badge>;
    return <span className={`mono whitespace-nowrap ${pool.low_stock && !lot?.closed ? 'text-danger' : !lot?.closed ? 'text-success' : ''}`}>{label}</span>;
  }},
];

function MaterialBreakdownTable({pools}: {pools: InventoryPool[]}) {
  const data = useMemo(() => pools.map(pool => ({
    pool, children: pool.lots.map(lot => ({pool, lot})),
  })), [pools]);
  return <section className="material-breakdown">
    <div className="section-heading"><h2>Material Consumption Breakdown</h2>
      <small className="mono muted">Material-consuming steps only (Steps 2, 3 &amp; 5)</small></div>
    <DataTable<MaterialRow> data={data} columns={materialColumns} label="Material Consumption Breakdown"
      getSubRows={row => row.children} initialExpanded={{0: true}} />
  </section>;
}

function ResourceConsumptionLedgerTable({pools, steps}: {pools: Pool[]; steps: StepBreakdown[]}) {
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');
  const [step, setStep] = useState('');
  const [page, setPage] = useState(1);
  const filters: Filters = {
    ...(search.trim() ? {search: search.trim()} : {}), ...(resource ? {resource} : {}),
    ...(step ? {step} : {}), ...(page > 1 ? {page} : {}),
  };
  const query = useResourceLedger(filters);
  const open = useOpenOrder();
  const columns = useMemo<ColumnDef<LedgerRow>[]>(() => [
    {accessorKey: 'logged_at', header: 'Timestamp', cell: ({row}) => {
      const timestamp = ictTimestamp(row.original.logged_at);
      return <time className="mono whitespace-nowrap" dateTime={row.original.logged_at}
        title={`${timestamp.date} ${timestamp.time} Bangkok time (UTC+7)`}>
        {timestamp.time}
      </time>;
    }},
    {accessorKey: 'order_code', header: 'Order ID', cell: ({row}) => <button className="order-link mono" onClick={() => open(row.original.order_code)}>{row.original.order_code}</button>},
    {id: 'step', header: 'Step', cell: ({row: {original: {step}}}) => `Step ${step.sequence_number} · ${step.short_name}`},
    {accessorKey: 'resource_name', header: 'Material & Lot #', cell: ({row: {original: item}}) =>
      <div className="ledger-material"><small className="mono">{item.resource_name} · {item.lot_number_snapshot || item.station_code}</small>
        {(item.split_count > 1 || item.lot_closed) && <Badge>
          {[item.split_count > 1 ? `Split ${item.split_index}/${item.split_count}` : '', item.lot_closed ? 'Lot Closed' : ''].filter(Boolean).join(' · ')}
        </Badge>}</div>},
    {accessorKey: 'quantity_consumed', header: 'Quantity Deducted', cell: ({row}) => <span className="mono whitespace-nowrap">{Number(row.original.quantity_consumed) > 0 ? '−' : ''}{amount(row.original.quantity_consumed, row.original.unit)}</span>},
    {accessorKey: 'operator_id', header: 'Operator ID', cell: ({row}) => <small className="mono">{row.original.operator_id}</small>},
  ], [open]);

  return <section aria-busy={query.isFetching}>
    <div className="section-heading ledger-heading"><div className="ledger-title"><h2>Material Consumption Ledger</h2>
      {query.data && <Badge><span className="mono">{query.data.count} {query.data.count === 1 ? 'entry' : 'entries'}</span></Badge>}</div>
      <div className="ledger-filters">
        <label className="search-field"><Search size={15} /><Input type="search" aria-label="Search consumption ledger" placeholder="Order ID or Lot #…" value={search} maxLength={100}
          onChange={event => {setSearch(event.target.value); setPage(1);}} /></label>
        <SelectControl aria-label="Filter ledger by resource" value={resource || 'all'}
          onValueChange={value => {setResource(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Materials'}, ...pools.map(pool => ({value: pool.code, label: pool.name}))]} />
        <SelectControl aria-label="Filter ledger by step" value={step || 'all'}
          onValueChange={value => {setStep(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Steps'}, ...steps.map(({step: stage}) =>
            ({value: String(stage.sequence_number), label: `Step ${stage.sequence_number}`}))]} />
      </div>
    </div>
    {query.data ? <>
      <DataTable data={query.data.results} columns={columns} label="Material Consumption Ledger" />
      <Pagination page={query.data.page} pageCount={query.data.page_count} count={query.data.count} busy={query.isPlaceholderData} onPage={setPage} />
    </> : <QueryMessage error={query.error} retry={() => void query.refetch()} />}
  </section>;
}

export function ResourceAnalytics() {
  const [replenish, setReplenish] = useState(false);
  const query = useResourceAnalytics();
  const data = query.data;
  return <div className="page resources-page">
    <PageHeading title="Resource & Inventory Monitor" subtitle="Discrete biomaterial lots, sterilization consumables, and UDI packaging kit reservations across Steps 1–5.">
      <Button variant="outline" className="text-primary" disabled={!data?.resource_pools.length} onClick={() => setReplenish(true)}><PlusSquare size={16} />Replenish Stock</Button>
    </PageHeading>
    {data ? <>
      <section>
        <div className="section-heading"><h2>Material Pool Status ({data.resource_pools.length} Active Pools)</h2><AllocationLegend /></div>
        <div className="pool-grid">{data.resource_pools.map(pool => <ResourcePoolCard key={pool.code} pool={pool} />)}</div>
      </section>
      <MaterialBreakdownTable pools={data.resource_pools} />
      <ResourceConsumptionLedgerTable pools={data.resource_pools} steps={data.step_breakdown} />
      {replenish && <ReplenishResourceModal pools={data.resource_pools} close={() => setReplenish(false)} />}
    </> : <QueryMessage error={query.error} retry={() => void query.refetch()} />}
  </div>;
}
