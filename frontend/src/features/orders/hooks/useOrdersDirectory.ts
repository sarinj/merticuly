import { useState } from 'react';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';
import useDebounceCallback from '@/hooks/useDebounceCallback';
import { useOrdersQuery } from '@/services/order/query/useOrdersQuery';

interface OrdersDirectoryFilters {
  search: string;
  status: string;
  step: string;
  implant: string;
  sorting: SortingState;
  page: number;
}

export function useOrdersDirectory(initialSearch: string) {
  const [search, setSearch] = useState(initialSearch);
  const [filters, setFilters] = useState<OrdersDirectoryFilters>({
    search: initialSearch.trim(),
    status: '',
    step: '',
    implant: '',
    sorting: [],
    page: 1,
  });
  const {
    search: searchFilter,
    status,
    step,
    implant,
    sorting,
    page,
  } = filters;
  const sorted = sorting[0];
  const query = useOrdersQuery({
    ...(searchFilter ? { search: searchFilter } : {}),
    ...(status ? { status } : {}),
    ...(step ? { step } : {}),
    ...(implant ? { implant_category: implant } : {}),
    ...(sorted ? { ordering: `${sorted.desc ? '-' : ''}${sorted.id}` } : {}),
    ...(page > 1 ? { page } : {}),
  });

  function updateFilters(changes: Partial<typeof filters>) {
    setFilters((current) => ({ ...current, ...changes, page: 1 }));
  }

  const applySearch = useDebounceCallback((value: string) => {
    updateFilters({ search: value.trim() });
  }, 300);

  const updateSorting: OnChangeFn<SortingState> = (next) => {
    setFilters((current) => ({
      ...current,
      sorting: typeof next === 'function' ? next(current.sorting) : next,
      page: 1,
    }));
  };

  function setPage(page: number) {
    setFilters((current) => ({ ...current, page }));
  }

  function changeSearch(value: string) {
    setSearch(value);
    applySearch(value);
  }

  function changeStatus(value: string) {
    updateFilters({ status: value });
  }

  function changeStep(value: string) {
    updateFilters({ step: value === 'all' ? '' : value });
  }

  function changeImplant(value: string) {
    updateFilters({ implant: value === 'all' ? '' : value });
  }

  return {
    query,
    search,
    status,
    step,
    implant,
    sorting,
    setPage,
    updateSorting,
    changeSearch,
    changeStatus,
    changeStep,
    changeImplant,
  };
}
