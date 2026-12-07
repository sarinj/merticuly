import { useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/mes';
import { DataTable } from '@/components/ui/DataTable';
import { cn } from '@/lib/utils';
import type { Configuration, Station } from '@/services/settings/interface';
import { RowActions } from './SettingsControls';

interface StationsTableProps {
  data: Configuration;
  edit: (station: Station) => void;
  remove: (station: Station) => void;
}
export function StationsTable({ data, edit, remove }: StationsTableProps) {
  const [filter, setFilter] = useState(0);
  const steps = new Map(data.steps.map((step) => [step.sequence_number, step]));
  const counts = new Map<number, number>();
  for (const station of data.stations)
    counts.set(
      station.step_sequence,
      (counts.get(station.step_sequence) ?? 0) + 1
    );
  const columns: ColumnDef<Station>[] = [
    {
      header: 'Station ID',
      accessorKey: 'code',
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.code}</span>
      ),
    },
    {
      header: 'Step',
      accessorKey: 'step_sequence',
      cell: ({ row }) => {
        const step = steps.get(row.original.step_sequence);
        return `Step ${row.original.step_sequence} · ${step?.code === 'post-process' ? 'Post-Processing' : step?.name}`;
      },
    },
    {
      header: 'Current Assignment',
      id: 'assignment',
      cell: ({ row }) => {
        const assignment = row.original.assignment;
        return (
          <span
            className={cn('font-mono text-[11px]', {
              'text-amber-700': assignment?.held,
            })}
          >
            {assignment?.order_code ?? '–'}
            {assignment?.held && ' (Hold)'}
          </span>
        );
      },
    },
    {
      header: 'Availability',
      id: 'status',
      cell: ({ row }) => {
        const { assignment, is_down } = row.original;
        if (assignment?.held) return <Badge tone="amber">Occupied</Badge>;
        if (assignment) return <Badge tone="blue">In Use</Badge>;
        if (is_down) return <Badge tone="red">Maintenance</Badge>;
        return <Badge tone="green">Available</Badge>;
      },
    },
    {
      header: () => <span className="block text-right">Action</span>,
      id: 'actions',
      cell: ({ row }) => (
        <RowActions
          name={row.original.code}
          edit={() => edit(row.original)}
          remove={() => remove(row.original)}
          occupied={!!row.original.assignment}
        />
      ),
    },
  ];
  const filters = [
    { id: 0, label: `All Steps (${data.stations.length})` },
    ...data.steps.map((s) => ({
      id: s.sequence_number,
      label: `${s.sequence_number}. ${s.code === 'post-process' ? 'Post-Process' : s.short_name} (${counts.get(s.sequence_number) ?? 0})`,
    })),
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap gap-1"
          aria-label="Filter stations by step"
        >
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={cn(
                'rounded-md border border-line bg-white px-2 py-0.5 text-xs font-semibold text-muted',
                {
                  'border-blue-soft bg-blue-soft text-sky-900':
                    filter === item.id,
                }
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <small className="text-xs text-muted">
          Stations with active orders cannot be set to Maintenance until
          released.
        </small>
      </div>
      <div className="min-w-0">
        <DataTable
          data={data.stations.filter(
            (s) => !filter || s.step_sequence === filter
          )}
          columns={columns}
          label="Manufacturing stations"
          tableClassName="min-w-[690px] [&_td]:px-4 [&_th]:bg-surface [&_th]:px-4"
          empty="No stations assigned to this step."
        />
      </div>
    </div>
  );
}
