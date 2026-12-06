import { useState } from 'react';
import type { Filters } from '@/services/shared/interface';
import { useResourceLedgerQuery } from '@/services/resource/query/useResourceLedgerQuery';

export function useStockMovementLedger() {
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

  function changeSearch(value: string) {
    setSearch(value);
    setPage(1);
  }

  function changeResource(value: string) {
    setResource(value === 'all' ? '' : value);
    setPage(1);
  }

  function changeActivity(value: string) {
    setActivity(value === 'all' ? '' : value);
    setPage(1);
  }

  return {
    query,
    search,
    resource,
    activity,
    setPage,
    changeSearch,
    changeResource,
    changeActivity,
  };
}
