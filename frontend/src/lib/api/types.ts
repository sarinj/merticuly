export enum Status {
  QUEUED = 'QUEUED',
  IN_PROGRESS = 'IN_PROGRESS',
  ON_HOLD = 'ON_HOLD',
  DISPATCHED = 'DISPATCHED',
}

export const implants = {
  CRANIAL_TI: 'Custom Titanium Cranial Plate',
  MANDIBULAR_TI: 'Mandibular Reconstruction Plate',
  ORBITAL_TI: 'Orbital Floor Mesh Implant',
  CRANIAL_PEEK: 'PEEK Cranial Prosthesis',
};
export type Implant = keyof typeof implants;
export type Quantity = number | string;
export type Unit = 'g' | 'units';
export const resourceCodes = [
  'TI_POWDER',
  'PEEK_FILAMENT',
  'STERILE_PACK',
  'UDI_KIT',
] as const;
export type ResourceCode = (typeof resourceCodes)[number];
export const materialShortNames: Record<ResourceCode, string> = {
  TI_POWDER: 'Ti-6Al-4V',
  PEEK_FILAMENT: 'PEEK',
  STERILE_PACK: 'Sterile Pack',
  UDI_KIT: 'UDI Kit',
};

export interface Step {
  sequence_number: number;
  code: string;
  name: string;
  short_name: string;
  max_concurrent_capacity: number;
}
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
  steps: Step[];
  reserved_count: number;
  lots: MaterialLot[];
}
export interface Requirement {
  resource_code: ResourceCode;
  name: string;
  unit: Unit;
  category: Pool['category'];
  baseline_quantity: Quantity;
  reserved_quantity: Quantity | null;
  active_lot_number: string;
  unreserved_available: Quantity;
  deficit: Quantity;
  reserved_lots: Record<string, string>;
  lot_options?: {
    lot_number: string;
    deductible_quantity: Quantity;
    unreserved_available: Quantity;
  }[];
}
export interface Execution {
  attempt_number: number;
  station_code: string;
  queued_at: string;
  started_at: string | null;
  hold_reason: string;
  held_by_operator: string;
  qa_verified: boolean;
  requirements?: Requirement[];
}
export interface Order {
  order_code: string;
  case_reference: string;
  hospital_code: string;
  implant_category: Implant;
  implant_name: string;
  priority: 'URGENT' | 'STANDARD';
  status: Status;
  current_step: Step;
  target_delivery_date: string;
  udi_code: string | null;
  active_material_lot: string;
  overdue: boolean;
  completed_at: string | null;
  current_execution: Execution | null;
}
export interface OrderDetail extends Order {
  stations: { code: string; occupied: boolean; is_down: boolean }[];
  progress: (Step & { status: Status | 'COMPLETED' | 'REWORKED' | null })[];
  audit_events: OrderAuditEvent[];
}
export interface OrderAuditEvent {
  id: number;
  event_type: string;
  step: Step | null;
  title: string;
  detail: string;
  operator_id: number | null;
  operator_name: string;
  station_code: string | null;
  lots: {
    resource_code: ResourceCode;
    lot_number: string;
    quantity: Quantity;
    unit: Unit;
  }[];
  resource_summary_badge: string;
  created_at: string;
}
export interface FloorStep extends Step {
  occupied_stations: string[];
  available_stations: string[];
  down_stations: string[];
  active_orders: Order[];
  queued_orders: Order[];
  active_count: number;
  hold_count: number;
  is_bottleneck: boolean;
}
export interface Dashboard {
  active_count: number;
  on_schedule_count: number;
  overdue_count: number;
  stage_counts: number[];
  active_reservations_summary: Pick<
    Pool,
    'code' | 'name' | 'unit' | 'reserved_quantity' | 'unreserved_available'
  >[];
  dispatched_count: number;
  udi_verified_count: number;
  steps: FloorStep[];
  active_orders: Order[];
  resource_pools: Pool[];
}
export interface Pipeline {
  steps: FloorStep[];
  resource_pools: Pool[];
  bottleneck_alerts: number[];
  hold_alerts: Order[];
  deficit_forecasts: (Requirement & {
    order_code: string;
    step_sequence: number;
  })[];
}
export interface Page<T> {
  results: T[];
  count: number;
  page: number;
  page_count: number;
  page_size: number;
}
export type OrdersPage = Page<Order> & {
  facets: Record<
    'all' | 'in_progress' | 'hold' | 'queued' | 'dispatched',
    number
  >;
};
export type Filters = Record<string, string | number>;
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
export interface Operator {
  id: number;
  operator_code: string;
  name: string;
  role: string;
}
export interface OperatorDirectory {
  default: Operator;
  operators: Operator[];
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
