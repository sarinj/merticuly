import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import type { Filters } from '@/services/shared/interface';
import type { StockMovement, Pool } from '@/services/resource/interface';
import { ictTimestamp } from '@/lib/ict';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { useResourceLedgerQuery } from '@/services/resource/query/useResourceLedgerQuery';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { DataTable, Pagination } from '@/components/ui/DataTable';
import { amount, Badge, QueryMessage } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

interface StockMovementLedgerProps {
  pools: Pool[];
}

export function StockMovementLedger({ pools }: StockMovementLedgerProps) {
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
              className="font-mono whitespace-nowrap"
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
              className="order-link hover:underline [td_&]:whitespace-nowrap text-[12px] font-semibold font-mono"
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
          <div className="flex items-center gap-2 flex-wrap">
            <small className="font-mono">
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
            <span className={cn('font-mono whitespace-nowrap', tone)}>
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
      <div className="section-heading flex items-center justify-between gap-2 min-w-[0] [section>&]:mb-2 mobile:[section>&]:flex-wrap flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <h2>Stock Movement Ledger</h2>
          {query.data && (
            <Badge>
              <span className="font-mono">
                {query.data.count}{' '}
                {query.data.count === 1 ? 'entry' : 'entries'}
              </span>
            </Badge>
          )}
        </div>
        <div
          className={cn(
            '[&_.select-trigger]:h-[30px] [&_.select-trigger]:py-0 [&_.select-trigger]:px-2',
            '[&_.select-trigger]:text-[12px] [&_.select-trigger]:w-auto [&_.select-trigger]:max-w-[202px]',
            '[&_.select-trigger]:min-h-[30px]',
            'flex flex-wrap items-center gap-2',
            '[&_.search-field]:w-40 [&_.search-field]:h-[30px] [&_.search-field]:text-[12px]',
            '[&_.search-field]:px-2'
          )}
        >
          <label
            className={cn(
              'search-field flex items-center gap-2 w-[min(448px,_100%)] min-w-[0] py-0 px-3 text-muted h-[38px]',
              'bg-surface border border-line rounded-md',
              'focus-within:border-medical-cyan [&_input]:border-0 [&_input]:bg-transparent [&_input]:min-w-[0]',
              '[&_input]:w-full [&_input]:[outline:none] [&_input::placeholder]:text-muted'
            )}
          >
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
