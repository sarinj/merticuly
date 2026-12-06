'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  PlusSquare,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import type { Filters } from '@/services/shared/interface';
import type {
  InventoryPool,
  StockMovement,
  MaterialLot,
  Pool,
} from '@/services/resource/interface';
import { ictTimestamp } from '@/lib/ict';
import { useResourceAnalyticsQuery } from '@/services/resource/query/useResourceAnalyticsQuery';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { useResourceLedgerQuery } from '@/services/resource/query/useResourceLedgerQuery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import {
  AllocationLegend,
  amount,
  Badge,
  PageHeading,
  QueryMessage,
  stageTone,
} from '@/components/ui/mes';
import { ResourcePoolCard } from './ResourcePoolCard';
import { AdjustLotStockModal } from './AdjustLotStockModal';
import { ReplenishResourceModal } from './ReplenishResourceModal';

interface MaterialRow {
  pool: InventoryPool;
  lot?: MaterialLot;
  children?: MaterialRow[];
}

const materialColumns: ColumnDef<MaterialRow>[] = [
  {
    id: 'material',
    header: 'Material / Lot',
    cell: ({ row }) => {
      const { pool, lot } = row.original;
      if (lot)
        return (
          <span className="mono material-lot-number">{lot.lot_number}</span>
        );
      const Icon = row.getIsExpanded() ? ChevronDown : ChevronRight;
      const active = pool.lots.filter((item) => !item.closed).length;
      const summary =
        pool.lots.length === 1 && active
          ? '1 Active Lot'
          : `${pool.lots.length} ${pool.lots.length === 1 ? 'Lot' : 'Lots'} · ${active} Active`;
      return (
        <button
          type="button"
          className="material-expand"
          onClick={row.getToggleExpandedHandler()}
          aria-expanded={row.getIsExpanded()}
        >
          <Icon size={15} aria-hidden="true" />
          <span>
            {pool.name}
            <small className="cell-note mono">{summary}</small>
          </span>
        </button>
      );
    },
  },
  {
    id: 'used',
    header: 'Used In / Lot Status',
    cell: ({
      row: {
        original: { pool, lot },
      },
    }) =>
      lot ? (
        <Badge tone={lot.closed ? 'neutral' : 'green'}>
          {lot.closed ? 'Closed' : 'Active'}
        </Badge>
      ) : (
        <div className="material-step-badges">
          {pool.steps.map((step) => (
            <Badge tone={stageTone(step.sequence_number)} key={step.code}>
              Step {step.sequence_number} · {step.name}
            </Badge>
          ))}
        </div>
      ),
  },
  {
    id: 'consumed',
    header: 'Consumed',
    cell: ({
      row: {
        original: { pool, lot },
      },
    }) => (
      <span className="mono whitespace-nowrap">
        {amount((lot ?? pool).consumed_total, pool.unit)}
      </span>
    ),
  },
  {
    id: 'reserved',
    header: 'Reserved',
    cell: ({
      row: {
        original: { pool, lot },
      },
    }) => {
      const balance = lot ?? pool;
      return (
        <span
          className={`mono whitespace-nowrap ${balance.reserved_count ? 'text-warning' : ''}`}
        >
          {amount(balance.reserved_quantity, pool.unit)}
          {balance.reserved_count > 0 && ` (${balance.reserved_count} active)`}
        </span>
      );
    },
  },
  {
    id: 'available',
    header: 'Available',
    cell: ({
      row: {
        original: { pool, lot },
      },
    }) => {
      const label = amount((lot ?? pool).unreserved_available, pool.unit);
      if (!lot && pool.low_stock)
        return <Badge tone="red">{label} · Low</Badge>;
      return (
        <span
          className={`mono whitespace-nowrap ${pool.low_stock && !lot?.closed ? 'text-danger' : !lot?.closed ? 'text-success' : ''}`}
        >
          {label}
        </span>
      );
    },
  },
];

interface MaterialBreakdownTableProps {
  pools: InventoryPool[];
}

function MaterialBreakdownTable({ pools }: MaterialBreakdownTableProps) {
  const data = useMemo(
    () =>
      pools.map((pool) => ({
        pool,
        children: pool.lots.map((lot) => ({ pool, lot })),
      })),
    [pools]
  );
  return (
    <section className="material-breakdown">
      <div className="section-heading">
        <h2>Material Consumption Breakdown</h2>
        <small className="mono muted">
          Material-consuming steps only (Steps 2, 3 &amp; 5)
        </small>
      </div>
      <DataTable<MaterialRow>
        data={data}
        columns={materialColumns}
        label="Material Consumption Breakdown"
        getSubRows={(row) => row.children}
        initialExpanded={{ 0: true }}
      />
    </section>
  );
}

interface StockMovementLedgerProps {
  pools: Pool[];
}

function StockMovementLedger({ pools }: StockMovementLedgerProps) {
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');
  const [activity, setActivity] = useState('');
  const [page, setPage] = useState(1);
  const filters: Filters = {
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(resource ? { resource } : {}),
    ...(activity ? { activity } : {}),
    ...(page > 1 ? { page } : {}),
  };
  const query = useResourceLedgerQuery(filters);
  const open = useOpenOrder();
  const columns = useMemo<ColumnDef<StockMovement>[]>(
    () => [
      {
        accessorKey: 'logged_at',
        header: 'Time',
        cell: ({ row }) => {
          const timestamp = ictTimestamp(row.original.logged_at);
          return (
            <time
              className="mono whitespace-nowrap"
              dateTime={row.original.logged_at}
              title={`${timestamp.date} ${timestamp.time} Bangkok time (UTC+7)`}
            >
              {timestamp.time}
            </time>
          );
        },
      },
      {
        accessorKey: 'reference',
        header: 'Order / Ref',
        cell: ({ row: { original: item } }) =>
          item.order_code ? (
            <button
              className="order-link mono"
              onClick={() => open(item.order_code)}
            >
              {item.reference}
            </button>
          ) : (
            <span>{item.reference}</span>
          ),
      },
      { accessorKey: 'activity_label', header: 'Activity / Step' },
      {
        accessorKey: 'material_name',
        header: 'Material & Lot #',
        cell: ({ row: { original: item } }) => (
          <div className="ledger-material">
            <small className="mono">
              {item.material_name} · {item.material_lot}
            </small>
            {(item.split_count > 1 || item.lot_closed) && (
              <Badge>
                {[
                  item.split_count > 1
                    ? `Split ${item.split_index}/${item.split_count}`
                    : '',
                  item.lot_closed ? 'Lot Closed' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'change',
        header: 'Change',
        cell: ({ row: { original: item } }) => {
          const change = Number(item.change);
          const tone =
            change > 0
              ? 'text-success'
              : item.kind === 'ADJUSTMENT'
                ? 'text-warning'
                : '';
          return (
            <span className={`mono whitespace-nowrap ${tone}`}>
              {change > 0 ? '+' : change < 0 ? '−' : ''}
              {amount(Math.abs(change), item.unit)}
            </span>
          );
        },
      },
      {
        accessorKey: 'ledger_note',
        header: 'Note',
        cell: ({ row }) => row.original.ledger_note || '—',
      },
      {
        accessorKey: 'operator_name',
        header: 'Operator',
        cell: ({ row }) => row.original.operator_name || '—',
      },
    ],
    [open]
  );

  return (
    <section aria-busy={query.isFetching}>
      <div className="section-heading ledger-heading">
        <div className="ledger-title">
          <h2>Stock Movement Ledger</h2>
          {query.data && (
            <Badge>
              <span className="mono">
                {query.data.count}{' '}
                {query.data.count === 1 ? 'entry' : 'entries'}
              </span>
            </Badge>
          )}
        </div>
        <div className="ledger-filters">
          <label className="search-field">
            <Search size={15} />
            <Input
              type="search"
              aria-label="Search stock movements"
              placeholder="Order, Ref, or Lot #…"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <SelectControl
            aria-label="Filter ledger by resource"
            value={resource || 'all'}
            onValueChange={(value) => {
              setResource(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Materials' },
              ...pools.map((pool) => ({ value: pool.code, label: pool.name })),
            ]}
          />
          <SelectControl
            aria-label="Filter ledger by activity"
            value={activity || 'all'}
            onValueChange={(value) => {
              setActivity(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Activity' },
              { value: 'CONSUMPTION', label: 'Consumption' },
              { value: 'REPLENISHMENT', label: 'Replenishment' },
              { value: 'ADJUSTMENT', label: 'Stock Adjustment' },
            ]}
          />
        </div>
      </div>
      {query.data ? (
        <>
          <DataTable
            data={query.data.results}
            columns={columns}
            label="Stock Movement Ledger"
          />
          <Pagination
            page={query.data.page}
            pageCount={query.data.page_count}
            count={query.data.count}
            busy={query.isPlaceholderData}
            onPage={setPage}
          />
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </section>
  );
}

export function ResourceAnalytics() {
  const [stockAction, setStockAction] = useState<'replenish' | 'adjust' | null>(
    null
  );
  const query = useResourceAnalyticsQuery();
  const data = query.data;
  return (
    <div className="page resources-page">
      <PageHeading
        title="Resource & Inventory Monitor"
        subtitle="Discrete biomaterial lots, sterilization consumables, and UDI packaging kit reservations across Steps 1–5."
      >
        <div className="inventory-actions">
          <Button
            variant="outline"
            disabled={
              !data?.resource_pools.some((pool) =>
                pool.lots.some((lot) => !lot.closed)
              )
            }
            onClick={() => setStockAction('adjust')}
          >
            <SlidersHorizontal size={16} />
            Adjust Stock
          </Button>
          <Button
            variant="outline"
            className="text-primary"
            disabled={!data?.resource_pools.length}
            onClick={() => setStockAction('replenish')}
          >
            <PlusSquare size={16} />
            Replenish Stock
          </Button>
        </div>
      </PageHeading>
      {data ? (
        <>
          <section>
            <div className="section-heading">
              <h2>
                Material Pool Status ({data.resource_pools.length} Active Pools)
              </h2>
              <AllocationLegend />
            </div>
            <div className="pool-grid">
              {data.resource_pools.map((pool) => (
                <ResourcePoolCard key={pool.code} pool={pool} />
              ))}
            </div>
          </section>
          <MaterialBreakdownTable pools={data.resource_pools} />
          <StockMovementLedger pools={data.resource_pools} />
          {stockAction === 'replenish' && (
            <ReplenishResourceModal
              pools={data.resource_pools}
              close={() => setStockAction(null)}
            />
          )}
          {stockAction === 'adjust' && (
            <AdjustLotStockModal
              pools={data.resource_pools}
              close={() => setStockAction(null)}
            />
          )}
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
