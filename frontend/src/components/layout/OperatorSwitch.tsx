'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { useOperatorDirectoryQuery } from '@/services/operator/query/useOperatorDirectoryQuery';
import {
  readOperator,
  selectOperator,
  subscribeOperator,
} from '@/lib/operator-selection';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const serverOperator = () => null;

export function OperatorSwitch() {
  const directory = useOperatorDirectoryQuery().data;
  const selected = useSyncExternalStore(
    subscribeOperator,
    readOperator,
    serverOperator
  );
  const operator =
    directory?.operators.find((item) => String(item.id) === selected) ??
    directory?.default;

  useEffect(() => {
    if (
      directory &&
      selected &&
      !directory.operators.some((item) => String(item.id) === selected)
    ) {
      selectOperator(String(directory.default.id));
    }
  }, [directory, selected]);
  if (!operator || !directory) return null;
  const initials = operator.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <div className="mt-auto border-t border-line p-3 narrow:p-2 mobile:ml-auto mobile:mt-0 mobile:border-t-0 mobile:p-1">
      <Select value={String(operator.id)} onValueChange={selectOperator}>
        <SelectTrigger
          className="border-0 p-1 narrow:justify-center narrow:[&>svg]:hidden"
          aria-label={`Switch operator, current operator ${operator.name}`}
        >
          <span
            className={cn(
              'relative grid size-[34px] flex-none place-items-center !overflow-visible rounded-full bg-blue-soft',
              'text-[11px] font-bold text-sky-800',
              'after:absolute after:-bottom-px after:-right-px after:size-3 after:rounded-full after:border-2',
              "after:border-white after:bg-emerald-600 after:content-['']"
            )}
            aria-hidden="true"
          >
            {initials}
          </span>
          <span className="flex-1 narrow:hidden">
            <strong className="block truncate">{operator.name}</strong>
            <small className="block truncate font-normal text-muted">
              {operator.role || operator.operator_code}
            </small>
          </span>
        </SelectTrigger>
        <SelectContent>
          {directory.operators.map((user) => (
            <SelectItem key={user.id} value={String(user.id)}>
              {user.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
