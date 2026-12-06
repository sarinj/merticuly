import type { Pool } from '@/services/resource/interface';
import type { Quantity, Step, Unit } from '@/services/shared/interface';

export enum MaterialTiming {
  START = 'START',
  COMPLETE = 'COMPLETE',
}
export interface RecipeRow {
  step_sequence: number;
  resource_code: string;
  baseline_quantity: Quantity;
  timing: MaterialTiming;
}
export interface ImplantPiece {
  code: string;
  name: string;
  is_active: boolean;
  revision: number;
  recipe: RecipeRow[];
}
export interface Station {
  id: number;
  code: string;
  step_sequence: number;
  is_down: boolean;
  assignment: { order_code: string; held: boolean } | null;
}
export interface MaterialPool extends Pool {
  low_stock_threshold: Quantity;
}
export interface Configuration {
  pieces: ImplantPiece[];
  steps: Step[];
  stations: Station[];
  pools: MaterialPool[];
}
export type PieceInput = Pick<ImplantPiece, 'name' | 'is_active'>;
export type StationInput = Pick<Station, 'code' | 'step_sequence' | 'is_down'>;
export interface PoolInput {
  name: string;
  unit: Unit;
  low_stock_threshold: number;
}
