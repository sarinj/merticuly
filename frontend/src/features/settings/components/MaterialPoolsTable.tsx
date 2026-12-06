import type { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/mes';
import type { MaterialPool } from '@/services/settings/interface';
import type { Quantity, Unit } from '@/services/shared/interface';
import { cn } from '@/lib/utils';
import { RowActions } from './SettingsControls';

function balance(value: Quantity, unit: Unit) {
  return unit === 'units'
    ? Number(value).toLocaleString('en-US')
    : `${Number(value).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}g`;
}
interface MaterialPoolsTableProps {
  pools: MaterialPool[];
  edit: (pool: MaterialPool) => void;
  remove: (pool: MaterialPool) => void;
}
export function MaterialPoolsTable({
  pools,
  edit,
  remove,
}: MaterialPoolsTableProps) {
  const columns: ColumnDef<MaterialPool>[] = [
    { header: 'Material Pool', accessorKey: 'name' },
    {
      header: 'Unit',
      accessorKey: 'unit',
      cell: ({ row }) => (
        <span className="font-mono text-[11px]">
          {row.original.unit === 'g' ? 'grams (g)' : 'units'}
        </span>
      ),
    },
    {
      header: () => (
        <span className="block text-right">Low Stock Threshold</span>
      ),
      accessorKey: 'low_stock_threshold',
      cell: ({ row }) => (
        <span className="block text-right font-mono text-xs">
          {balance(row.original.low_stock_threshold, row.original.unit)}
        </span>
      ),
    },
    {
      header: () => (
        <span className="block text-right">Current Unreserved</span>
      ),
      accessorKey: 'unreserved_available',
      cell: ({ row }) => (
        <span
          className={cn('block text-right font-mono text-xs', {
            'text-danger': row.original.low_stock,
          })}
        >
          {balance(row.original.unreserved_available, row.original.unit)}
        </span>
      ),
    },
    {
      header: 'Pool Health',
      id: 'health',
      cell: ({ row }) => (
        <Badge tone={row.original.low_stock ? 'red' : 'green'}>
          {row.original.low_stock ? 'Low Stock' : 'Healthy'}
        </Badge>
      ),
    },
    {
      header: () => <span className="block text-right">Action</span>,
      id: 'action',
      cell: ({ row }) => (
        <RowActions
          name={row.original.name}
          edit={() => edit(row.original)}
          remove={() => remove(row.original)}
        />
      ),
    },
  ];
  return (
    <div className="min-w-0">
      <DataTable
        data={pools}
        columns={columns}
        label="Material pools"
        tableClassName="min-w-[680px] [&_td]:px-4 [&_th]:bg-surface [&_th]:px-4"
        empty="No material pools configured."
      />
    </div>
  );
}
