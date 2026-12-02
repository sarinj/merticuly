'use client';

import { useMemo, useState } from 'react';
import { PlusSquare, Search } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { materialShortNames, type Filters, type LedgerRow, type Pool, type StepBreakdown } from '@/lib/api/types';
import { ictTimestamp } from '@/lib/ict';
import { useResourceAnalytics, useResourceLedger } from '@/lib/hooks/use-mes-queries';
import { useOpenOrder } from '@/components/layout/order-overlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import { AllocationLegend, amount, PageHeading, QueryMessage } from '@/components/ui/mes';
import { ResourcePoolCard } from './PoolAllocation';
import { ReplenishResourceModal } from './ReplenishResourceModal';

const materialFreeStages: Record<number, string> = {
  1: 'No Physical Material (Digital CAD)',
  4: 'No Physical Material (CMM Check)',
};

function BreakdownTotals({row, field}: {row: StepBreakdown; field: 'consumed' | 'reserved'}) {
  const entries = row.material.filter(material => Number(material[field]) > 0);
  const reserved = field === 'reserved';
  const totals = entries.map(material => {
    const name = material.unit === 'g' ? ` ${materialShortNames[material.resource_code]}` : '';
    const count = reserved ? ` (${material.reserved_count} active)` : '';
    return `${amount(material[field], material.unit)}${name}${count}`;
  });
  return <small className={`mono ${reserved && entries.length ? 'text-warning' : ''}`}>
    {totals.join(' · ') || amount(0, row.material[0]?.unit ?? (row.step.sequence_number === 1 ? 'g' : 'units'))}
  </small>;
}

const breakdownColumns: ColumnDef<StepBreakdown>[] = [
  {id: 'step', header: 'Manufacturing Step', cell: ({row: {original: {step}}}) => `${step.sequence_number}. ${step.name}`},
  {id: 'material', header: 'Consumable / Material Used', cell: ({row: {original: {material, step}}}) =>
    <small className="muted">{material.map(item => item.name).join(' · ') || materialFreeStages[step.sequence_number] || '—'}</small>},
  {id: 'consumed', header: 'Cumulative Consumed', cell: ({row}) => <BreakdownTotals row={row.original} field="consumed" />},
  {id: 'reserved', header: 'Active Reserved', cell: ({row}) => <BreakdownTotals row={row.original} field="reserved" />},
];

function StepBreakdownTable({breakdown}: {breakdown: StepBreakdown[]}) {
  return <section className="panel step-breakdown">
    <div className="section-heading"><h2>Step-by-Step Material Consumption Breakdown</h2>
      <small className="mono muted">Physical Stock Only</small></div>
    <DataTable data={breakdown} columns={breakdownColumns} label="Step-by-Step Material Consumption Breakdown" />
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
      return <time className="mono whitespace-nowrap" dateTime={row.original.logged_at} title="Bangkok time (UTC+7)">
        {timestamp.time}<small className="cell-note">{timestamp.date}</small>
      </time>;
    }},
    {accessorKey: 'order_code', header: 'Order ID', cell: ({row}) => <button className="order-link mono" onClick={() => open(row.original.order_code)}>{row.original.order_code}</button>},
    {id: 'step', header: 'Step', cell: ({row: {original: {step}}}) => `Step ${step.sequence_number} · ${step.short_name}`},
    {accessorKey: 'resource_name', header: 'Material & Lot #', cell: ({row: {original: item}}) =>
      <small className="mono">{item.resource_name} · {item.lot_number_snapshot || item.station_code}
        {item.lot_number_snapshot && item.lot_number_snapshot !== item.station_code && <span className="cell-note">{item.station_code}</span>}</small>},
    {accessorKey: 'quantity_consumed', header: 'Quantity Deducted', cell: ({row}) => <span className="mono whitespace-nowrap">{Number(row.original.quantity_consumed) > 0 ? '−' : ''}{amount(row.original.quantity_consumed, row.original.unit)}</span>},
    {accessorKey: 'operator_id', header: 'Operator ID', cell: ({row}) => <small className="mono">{row.original.operator_id}</small>},
  ], [open]);

  return <section aria-busy={query.isFetching}>
    <div className="section-heading ledger-heading"><h2>Material Consumption Ledger</h2>
      <div className="ledger-filters">
        <label className="search-field"><Search size={15} /><Input type="search" aria-label="Search consumption ledger" placeholder="Search ledger" value={search} maxLength={100}
          onChange={event => {setSearch(event.target.value); setPage(1);}} /></label>
        <SelectControl aria-label="Filter ledger by step" value={step || 'all'}
          onValueChange={value => {setStep(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Steps'}, ...steps.map(({step: stage}) =>
            ({value: String(stage.sequence_number), label: `Step ${stage.sequence_number}`}))]} />
        <SelectControl aria-label="Filter ledger by resource" value={resource || 'all'}
          onValueChange={value => {setResource(value === 'all' ? '' : value); setPage(1);}}
          options={[{value: 'all', label: 'All Resources'}, ...pools.map(pool => ({value: pool.code, label: pool.name}))]} />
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
      <StepBreakdownTable breakdown={data.step_breakdown} />
      <ResourceConsumptionLedgerTable pools={data.resource_pools} steps={data.step_breakdown} />
      {replenish && <ReplenishResourceModal pools={data.resource_pools} close={() => setReplenish(false)} />}
    </> : <QueryMessage error={query.error} retry={() => void query.refetch()} />}
  </div>;
}
