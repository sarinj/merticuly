import { CircleCheck, TriangleAlert } from 'lucide-react';
import { type Implant } from '@/services/order/interface';
import {
  materialShortName,
  type Analytics,
  type Pool,
  type ResourceCode,
} from '@/services/resource/interface';
import { amount, Badge } from '@/components/ui/mes';
import { cn } from '@/lib/utils';

const categoryLabels: Record<Pool['category'], string> = {
  RAW_BIOMATERIAL: 'Raw Biomaterial',
  STERILE_CONSUMABLE: 'Sterilization Consumable',
  PACKAGING_KIT: 'Packaging Consumable',
};

interface FeasibilityProps {
  data: Analytics;
  implant: Implant;
}

export function Feasibility({ data, implant }: FeasibilityProps) {
  const rows = data.recipe_matrix[implant] ?? [];
  const totals = new Map<ResourceCode, number>();
  const firstShortStep = new Map<ResourceCode, number>();
  const pools = new Map(data.resource_pools.map((pool) => [pool.code, pool]));
  for (const row of rows) {
    const total =
      (totals.get(row.resource_code) ?? 0) +
      Math.round(Number(row.baseline_quantity) * 100);
    totals.set(row.resource_code, total);
    const pool = pools.get(row.resource_code);
    if (
      pool &&
      total > Math.round(Number(pool.allocatable_unreserved) * 100) &&
      !firstShortStep.has(row.resource_code)
    ) {
      firstShortStep.set(row.resource_code, row.step_sequence);
    }
  }
  return (
    <section
      className={cn(
        'bg-surface border border-line rounded-lg p-4',
        '[&_.section-heading]:[border-bottom:1px_solid_var(--line)] [&_.section-heading]:pb-2',
        '[&_p]:text-[12px] [&_p]:mt-2 [&_.estimate-values]:[border-top:1px_solid_var(--line)]',
        '[&_.estimate-values]:pt-2'
      )}
    >
      <h3>Estimated Material Allocation (Steps 1–5)</h3>
      <div
        className="flex flex-wrap gap-1 my-2 [&_.badge]:whitespace-normal [&_.badge_svg]:shrink-0"
        aria-live="polite"
      >
        {!firstShortStep.size && (
          <Badge tone="green">
            <CircleCheck size={13} /> Sufficient Stock Available
          </Badge>
        )}
        {[...firstShortStep].map(([code, step]) => {
          const pool = pools.get(code);
          if (!pool) return null;
          const needed = rows
            .filter(
              (row) => row.resource_code === code && row.step_sequence <= step
            )
            .reduce(
              (sum, row) =>
                sum + Math.round(Number(row.baseline_quantity) * 100),
              0
            );
          const deficit =
            (needed - Math.round(Number(pool.allocatable_unreserved) * 100)) /
            100;
          return (
            <Badge tone="amber" key={code}>
              <TriangleAlert size={13} /> Low {materialShortName(pool.name)}{' '}
              Stock: {amount(pool.allocatable_unreserved, pool.unit)} Avail
              (Replenish +{amount(deficit, pool.unit)} before Step {step})
            </Badge>
          );
        })}
      </div>
      <div
        className={cn(
          'estimate-values grid grid-cols-[repeat(auto-fit,_minmax(100px,_1fr))] gap-2',
          '[&_small]:block [&_small]:text-muted [&_small]:text-[11px] [&_strong]:text-[13px]'
        )}
      >
        {data.resource_pools
          .filter((pool) => totals.has(pool.code))
          .map((pool) => {
            const quantity = (totals.get(pool.code) ?? 0) / 100;
            return (
              <div key={pool.code}>
                <small>{categoryLabels[pool.category]}</small>
                <strong className="font-mono">
                  {pool.unit === 'g'
                    ? `${amount(quantity, pool.unit)} ${materialShortName(pool.name)}`
                    : `${quantity} ${pool.name}`}
                </strong>
              </div>
            );
          })}
      </div>
    </section>
  );
}
