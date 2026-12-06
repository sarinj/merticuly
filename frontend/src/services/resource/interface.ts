import type { Implant, ImplantOption } from '../order/interface';
import type { Quantity, Step, Unit } from '../shared/interface';

export type ResourceCode = string;

const shortNames: Record<string, string> = {
  'Ti-6Al-4V Powder': 'Ti-6Al-4V',
  'PEEK Filament': 'PEEK',
  'Autoclave Sterile Pack': 'Sterile Pack',
  'Sterile UDI Kit': 'UDI Kit',
};
export const materialShortName = (name: string) =>
  Object.hasOwn(shortNames, name) ? shortNames[name] : name;

export interface Pool {
  code: ResourceCode;
  name: string;
  category: 'RAW_BIOMATERIAL' | 'STERILE_CONSUMABLE' | 'PACKAGING_KIT';
  unit: Unit;
  total_stock: Quantity;
  consumed_total: Quantity;
  reserved_quantity: Quantity;
  available_stock: Quantity;
  unreserved_available: Quantity;
  active_lot_number: string;
  low_stock: boolean;
}

export interface MaterialLot {
  lot_number: string;
  consumed_total: Quantity;
  reserved_quantity: Quantity;
  unreserved_available: Quantity;
  reserved_count: number;
  closed: boolean;
}

export interface InventoryPool extends Pool {
  allocatable_unreserved: Quantity;
  steps: Step[];
  reserved_count: number;
  lots: MaterialLot[];
}

export interface MaterialBalance {
  resource_code: ResourceCode;
  name: string;
  unit: Unit;
  consumed: Quantity;
  reserved: Quantity;
  reserved_count: number;
}

export interface StepBreakdown {
  step: Step;
  material: MaterialBalance[];
}

export interface Analytics {
  implant_options: ImplantOption[];
  resource_pools: InventoryPool[];
  step_breakdown: StepBreakdown[];
  recipe_matrix: Record<
    Implant,
    {
      step_sequence: number;
      resource_code: ResourceCode;
      baseline_quantity: Quantity;
    }[]
  >;
}

export interface StockMovement {
  id: number;
  kind: 'CONSUMPTION' | 'REPLENISHMENT' | 'ADJUSTMENT';
  logged_at: string;
  order_code: string;
  reference: string;
  activity_label: string;
  material_name: string;
  material_lot: string;
  unit: Unit;
  change: Quantity;
  ledger_note: string;
  operator_name: string;
  split_index: number;
  split_count: number;
  lot_closed: boolean;
}
