import { Check, LockKeyhole, Undo2, type LucideIcon } from 'lucide-react';
import { amount } from '@/components/ui/mes';
import { cn } from '@/lib/utils';
import type { OrderAuditEvent } from '@/services/order/interface';
import {
  materialShortNames,
  type ResourceCode,
} from '@/services/resource/interface';

interface MaterialAction {
  label: string;
  icon: LucideIcon;
  tone: string;
}

const materialActions: Partial<Record<string, MaterialAction>> = {
  STEP_STARTED: {
    label: 'Material reserved',
    icon: LockKeyhole,
    tone: 'bg-blue-soft text-primary',
  },
  RETURNED_TO_QUEUE: {
    label: 'Reservation released',
    icon: Undo2,
    tone: 'bg-green-soft text-success',
  },
  STEP_COMPLETED: {
    label: 'Material consumed',
    icon: Check,
    tone: 'bg-canvas text-ink',
  },
};

interface TimelineMaterialsProps {
  eventType: string;
  lots: OrderAuditEvent['lots'];
}

export function TimelineMaterials({ eventType, lots }: TimelineMaterialsProps) {
  const action = materialActions[eventType];
  if (!action || !lots.length) return null;
  const { label, icon: Icon, tone } = action;
  const byMaterial = new Map<ResourceCode, OrderAuditEvent['lots']>();
  for (const lot of lots) {
    const group = byMaterial.get(lot.resource_code);
    if (group) group.push(lot);
    else byMaterial.set(lot.resource_code, [lot]);
  }

  return Array.from(byMaterial, ([code, rows]) => {
    const total = rows.reduce((sum, lot) => sum + Number(lot.quantity), 0);
    return (
      <div
        key={code}
        className="mt-2 overflow-hidden rounded-md border border-line"
      >
        <table
          aria-label={label}
          className="w-full table-fixed text-left text-xs"
        >
          <caption className={cn('px-2.5 py-1.5 text-left', tone)}>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Icon size={14} aria-hidden="true" />
                {label}
              </span>
              <span>
                {materialShortNames[code]}
                {rows.length > 1 && ` · ${amount(total, rows[0].unit)} total`}
              </span>
            </span>
          </caption>
          <colgroup>
            <col />
            <col className="w-24" />
          </colgroup>
          <thead
            className={rows.length === 1 ? 'sr-only' : 'text-[11px] text-muted'}
          >
            <tr>
              <th scope="col" className="px-2.5 pt-1.5 font-medium">
                Lot
              </th>
              <th scope="col" className="px-2.5 pt-1.5 text-right font-medium">
                Quantity
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((lot) => (
              <tr key={lot.lot_number}>
                <td className="px-2.5 py-1.5 font-mono [overflow-wrap:anywhere]">
                  {lot.lot_number}
                </td>
                <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-mono tabular-nums">
                  {amount(lot.quantity, lot.unit)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  });
}
