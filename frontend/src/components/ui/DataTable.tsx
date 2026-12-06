'use client';

import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  useReactTable,
  type ColumnDef,
  type ExpandedState,
  type OnChangeFn,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/utils';

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  label: string;
  containerClassName?: string;
  tableClassName?: string;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  empty?: string;
  getSubRows?: (row: T) => T[] | undefined;
  initialExpanded?: ExpandedState;
}

export function DataTable<T>({
  data,
  columns,
  label,
  containerClassName,
  tableClassName,
  sorting,
  onSortingChange,
  empty = 'No matching records.',
  getSubRows,
  initialExpanded,
}: DataTableProps<T>) {
  'use no memo';
  // eslint-disable-next-line react-hooks/incompatible-library -- Table instance methods read mutable state on each render.
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSubRows,
    getExpandedRowModel: getSubRows ? getExpandedRowModel() : undefined,
    initialState: { expanded: initialExpanded ?? {} },
    enableSorting: Boolean(onSortingChange),
    enableSortingRemoval: true,
    manualSorting: true,
    state: { sorting },
    onSortingChange,
  });

  return (
    <div
      className={cn(
        'overflow-x-auto border border-line rounded-lg bg-white',
        containerClassName
      )}
    >
      <table
        aria-label={label}
        className={cn(
          '[&_td_.font-mono:not(.order-link)]:text-slate-700 [&_td_.font-mono:not(.order-link)]:text-[11px]',
          '[&_td_.text-danger]:!text-danger',
          tableClassName
        )}
      >
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const Icon =
                  sorted === 'asc'
                    ? ArrowUp
                    : sorted === 'desc'
                      ? ArrowDown
                      : ArrowUpDown;
                const title = flexRender(
                  header.column.columnDef.header,
                  header.getContext()
                );
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted
                        ? sorted === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="sort-button inline-flex gap-[5px] items-center [&_svg]:opacity-[0.55]"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {title}
                        <Icon size={12} />
                      </button>
                    ) : (
                      title
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id} className={cn(row.depth && 'table-child-row')}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={columns.length}
                className="[td&]:text-center [td&]:text-muted [td&]:p-6"
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

interface PaginationProps {
  page: number;
  pageCount: number;
  count: number;
  busy: boolean;
  onPage: (page: number) => void;
}

export function Pagination({
  page,
  pageCount,
  count,
  busy,
  onPage,
}: PaginationProps) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 text-muted text-[12px] mt-2.5 [&>span]:mr-[5px]">
      <span>
        {count} results · Page {page} of {pageCount}
      </span>
      <Button
        size="small"
        variant="outline"
        disabled={busy || page <= 1}
        onClick={() => onPage(page - 1)}
      >
        Previous
      </Button>
      <Button
        size="small"
        variant="outline"
        disabled={busy || page >= pageCount}
        onClick={() => onPage(page + 1)}
      >
        Next
      </Button>
    </div>
  );
}
