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
    <div className="operator-picker">
      <Select value={String(operator.id)} onValueChange={selectOperator}>
        <SelectTrigger
          className="operator-switch"
          aria-label={`Switch operator, current operator ${operator.name}`}
        >
          <span className="operator-avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="operator-details">
            <strong>{operator.name}</strong>
            <small>{operator.role || operator.operator_code}</small>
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
