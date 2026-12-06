import { useState } from 'react';
import type { SortingState } from '@tanstack/react-table';
import type { Filters } from '@/services/shared/interface';
import { useOrdersQuery } from '@/services/order/query/useOrdersQuery';

export function useOrdersDirectory(initialSearch: string) {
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

  const updateSorting: typeof setSorting = (next) => {
    setSorting(next);
    setPage(1);
  };

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function changeStatus(value: string) {
    setStatus(value);
    setPage(1);
  }

  function changeStep(value: string) {
    setStep(value === 'all' ? '' : value);
    setPage(1);
  }

  function changeImplant(value: string) {
    setImplant(value === 'all' ? '' : value);
    setPage(1);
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
