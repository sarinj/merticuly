import { useMemo } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import type { InventoryPool, MaterialLot } from '@/services/resource/interface';
import { DataTable } from '@/components/ui/DataTable';
import { amount, Badge, stageTone } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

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
          <span className="font-mono material-lot-number">
            {lot.lot_number}
          </span>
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
          className="inline-flex items-center gap-2 text-left whitespace-nowrap"
          onClick={row.getToggleExpandedHandler()}
          aria-expanded={row.getIsExpanded()}
        >
          <Icon size={15} aria-hidden="true" />
          <span>
            {pool.name}
            <small className="block leading-4 font-mono">{summary}</small>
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
        <div className="flex flex-wrap gap-1">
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
      <span className="font-mono whitespace-nowrap">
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
          className={cn(
            'font-mono whitespace-nowrap',
            balance.reserved_count && 'text-warning'
          )}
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
          className={cn(
            'font-mono whitespace-nowrap',
            pool.low_stock && !lot?.closed
              ? 'text-danger'
              : !lot?.closed
                ? 'text-success'
                : ''
          )}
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

export function MaterialBreakdownTable({ pools }: MaterialBreakdownTableProps) {
  const data = useMemo(
    () =>
      pools.map((pool) => ({
        pool,
        children: pool.lots.map((lot) => ({ pool, lot })),
      })),
    [pools]
  );
  return (
    <section
      className={cn(
        '[&_th:nth-child(n+3)]:text-right [&_td:nth-child(n+3)]:text-right [&_.table-child-row]:bg-surface',
        '[&_.material-lot-number]:pl-[23px] [&_td_.text-warning]:!text-warning',
        '[&_td_.text-success]:!text-success'
      )}
    >
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap">
        <h2>Material Consumption Breakdown</h2>
        <small className="font-mono text-muted">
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
