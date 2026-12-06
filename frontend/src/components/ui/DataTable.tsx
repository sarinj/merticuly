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

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  label: string;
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
  sorting,
  onSortingChange,
  empty = 'No matching records.',
  getSubRows,
  initialExpanded,
}: DataTableProps<T>) {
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
    <div className="table-scroll">
      <table aria-label={label}>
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
                        className="sort-button"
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
              <tr
                key={row.id}
                className={row.depth ? 'table-child-row' : undefined}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="empty">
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
    <div className="pagination">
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
