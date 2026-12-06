'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import type { SortingState } from '@tanstack/react-table';
import { implants, Status } from '@/services/order/interface';
import type { Filters } from '@/services/shared/interface';
import { useOrdersQuery } from '@/services/order/query/useOrdersQuery';
import { Input } from '@/components/ui/input';
import { SelectControl } from '@/components/ui/select';
import { Pagination } from '@/components/ui/DataTable';
import { PageHeading, QueryMessage } from '@/components/ui/mes';
import { OrdersDirectoryTable } from './OrdersDirectoryTable';
import { cn } from '@/lib/utils';

const tabs = [
  ['', 'All', 'all'],
  [Status.IN_PROGRESS, 'In Progress', 'in_progress'],
  [Status.ON_HOLD, 'Quality Hold', 'hold'],
  [Status.QUEUED, 'Queued', 'queued'],
  [Status.DISPATCHED, 'Dispatched', 'dispatched'],
] as const;

const filterLabelClass =
  'inline-flex items-center gap-1.5 whitespace-nowrap text-[12px]';
const filterSelectClass =
  'h-[30px] min-h-[30px] w-auto max-w-[202px] px-2 py-0 text-[12px]';

interface OrdersDirectoryProps {
  initialSearch: string;
}

export function OrdersDirectory({ initialSearch }: OrdersDirectoryProps) {
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState('');
  const [step, setStep] = useState('');
  const [implant, setImplant] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [page, setPage] = useState(1);
  const sorted = sorting[0];
  const filters: Filters = {
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
    ...(step ? { step } : {}),
    ...(implant ? { implant_category: implant } : {}),
    ...(sorted ? { ordering: `${sorted.desc ? '-' : ''}${sorted.id}` } : {}),
    ...(page > 1 ? { page } : {}),
  };
  const query = useOrdersQuery(filters);
  const data = query.data;

  const updateSorting: typeof setSorting = (next) => {
    setSorting(next);
    setPage(1);
  };

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,_1fr)] content-start gap-4 p-6 mobile:px-3 mobile:py-4">
      <PageHeading
        title="Orders Directory"
        subtitle="Complete manufacturing order registry across active, held, queued, and dispatched implants."
      >
        {data && (
          <small className="font-mono whitespace-nowrap">
            Showing {data.results.length} of {data.count} orders
          </small>
        )}
      </PageHeading>
      <section
        className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-white px-4 py-[15px]"
        aria-label="Order filters"
      >
        <div className="mr-auto flex flex-wrap gap-1">
          {tabs.map(([value, label, facet]) => (
            <button
              key={facet}
              aria-pressed={status === value}
              className={cn(
                'min-h-[26px] whitespace-nowrap rounded-md border px-2 py-1 text-xs/4 font-[550] border-[#dceffb] bg-[#dceffb] text-sky-900',
                {
                  'border-transparent bg-surface text-slate-700 hover:border-sky-300':
                    status !== value,
                }
              )}
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
            >
              {label}
              {data && ` (${data.facets[facet]})`}
            </button>
          ))}
        </div>
        <div className={filterLabelClass}>
          Step
          <SelectControl
            aria-label="Filter orders by step"
            className={cn(filterSelectClass, 'xl:w-[104px]')}
            value={step || 'all'}
            onValueChange={(value) => {
              setStep(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Steps' },
              ...[1, 2, 3, 4, 5].map((number) => ({
                value: String(number),
                label: `Step ${number}`,
              })),
            ]}
          />
        </div>
        <div className={filterLabelClass}>
          Implant Category
          <SelectControl
            aria-label="Filter orders by implant category"
            className={cn(filterSelectClass, 'xl:w-[202px]')}
            value={implant || 'all'}
            onValueChange={(value) => {
              setImplant(value === 'all' ? '' : value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All Categories' },
              ...Object.entries(implants).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </div>
        {initialSearch && (
          <label
            className={cn(
              'flex h-[30px] w-40 min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-2',
              'text-[12px] text-muted focus-within:border-medical-cyan'
            )}
          >
            <Search size={15} />
            <Input
              type="search"
              aria-label="Filter orders by search"
              className="w-full min-w-0 border-0 bg-transparent placeholder:text-muted focus-visible:outline-none"
              maxLength={100}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
        )}
      </section>
      {data ? (
        <section aria-busy={query.isFetching}>
          <OrdersDirectoryTable
            data={data}
            sorting={sorting}
            setSorting={updateSorting}
          />
          <Pagination
            page={data.page}
            pageCount={data.page_count}
            count={data.count}
            busy={query.isPlaceholderData}
            onPage={setPage}
          />
        </section>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
