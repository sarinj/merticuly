import { useState } from 'react';
import useDebounceCallback from '@/hooks/useDebounceCallback';
import { useResourceLedgerQuery } from '@/services/resource/query/useResourceLedgerQuery';

export function useStockMovementLedger() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    resource: '',
    activity: '',
    page: 1,
  });
  const { search: searchFilter, resource, activity, page } = filters;
  const query = useResourceLedgerQuery({
    ...(searchFilter ? { search: searchFilter } : {}),
    ...(resource ? { resource } : {}),
    ...(activity ? { activity } : {}),
    ...(page > 1 ? { page } : {}),
  });

  function updateFilters(changes: Partial<typeof filters>) {
    setFilters((current) => ({ ...current, ...changes, page: 1 }));
  }

  const applySearch = useDebounceCallback((value: string) => {
    updateFilters({ search: value.trim() });
  }, 300);

  function setPage(page: number) {
    setFilters((current) => ({ ...current, page }));
  }

  function changeSearch(value: string) {
    setSearch(value);
    applySearch(value);
  }

  function changeResource(value: string) {
    updateFilters({ resource: value === 'all' ? '' : value });
  }

  function changeActivity(value: string) {
    updateFilters({ activity: value === 'all' ? '' : value });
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
