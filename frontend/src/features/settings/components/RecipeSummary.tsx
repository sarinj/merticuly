import { Badge } from '@/components/ui/mes';
import type { MaterialPool, RecipeRow } from '@/services/settings/interface';
import type { Quantity, Unit } from '@/services/shared/interface';

export function recipeCounts(rows: RecipeRow[]) {
  return {
    steps: new Set(rows.map((row) => row.step_sequence)).size,
    materials: rows.length,
  };
}
export function PieceStatus({ active }: { active: boolean }) {
  return (
    <Badge tone={active ? 'green' : 'neutral'}>
      {active ? 'Active' : 'Inactive'}
    </Badge>
  );
}

export function inputQuantity(value: Quantity, unit?: Unit) {
  return Number(value).toLocaleString('en-US', {
    useGrouping: false,
    minimumFractionDigits: unit === 'g' ? 1 : 0,
    maximumFractionDigits: 2,
  });
}

export function recipeFields(rows: RecipeRow[], pools: MaterialPool[]) {
  return rows.map((row) => ({
    ...row,
    baseline_quantity: inputQuantity(
      row.baseline_quantity,
      pools.find((pool) => pool.code === row.resource_code)?.unit
    ),
  }));
}
