const key = 'meticuly.operatorId';
const listeners = new Set<() => void>();
let selected: string | null | undefined;

export function readOperator() {
  if (selected === undefined) selected = window.sessionStorage.getItem(key);
  return selected;
}

export function selectOperator(value: string) {
  selected = value;
  window.sessionStorage.setItem(key, value);
  listeners.forEach((listener) => listener());
}

export function subscribeOperator(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
