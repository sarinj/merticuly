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
export type Unit = 'g' | 'hrs' | 'units';

export interface Step {
  sequence_number: number;
  code: string;
  name: string;
  short_name: string;
  max_concurrent_capacity: number;
}
export interface Pool {
  code: string;
  name: string;
  category: 'MATERIAL' | 'MACHINE' | 'LABOR' | 'PACKAGING';
  unit: Unit;
  total_capacity: Quantity;
  consumed_quantity: Quantity;
  reserved_quantity: Quantity;
  unreserved_available: Quantity;
  active_lot_number: string;
  low_stock: boolean;
}
export interface Requirement {
  resource_code: string;
  name: string;
  unit: Unit;
  category: Pool['category'];
  baseline_quantity: Quantity;
  reserved_quantity: Quantity | null;
  active_lot_number: string;
  unreserved_available: Quantity;
  deficit: Quantity;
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
  stations: {code: string; occupied: boolean}[];
  progress: (Step & {status: Status | 'COMPLETED' | 'REWORKED' | null})[];
  audit_events: {id: number; step: Step | null; title: string; detail: string; operator_id: string; resource_summary_badge: string; created_at: string}[];
}
export interface FloorStep extends Step {
  occupied_stations: string[];
  available_stations: string[];
  active_orders: Order[];
  queued_orders: Order[];
  active_count: number;
  hold_count: number;
}
export interface Dashboard {
  active_count: number;
  on_schedule_count: number;
  overdue_count: number;
  stage_counts: number[];
  active_reservations_summary: Pick<Pool, 'code' | 'name' | 'unit' | 'reserved_quantity' | 'unreserved_available'>[];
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
  deficit_forecasts: (Requirement & {order_code: string; step_sequence: number})[];
}
export interface Page<T> {
  results: T[];
  count: number;
  page: number;
  page_count: number;
  page_size: number;
}
export type OrdersPage = Page<Order> & {facets: Record<'all' | 'in_progress' | 'hold' | 'queued' | 'dispatched', number>};
export type Filters = Record<string, string | number>;
export interface Balance {
  unit: Unit;
  consumed: Quantity;
  reserved: Quantity;
}
export interface StepBreakdown {
  step: Step;
  material: Balance[];
  machine_hrs: Balance;
  labor_hrs: Balance;
}
export interface Analytics {
  resource_pools: Pool[];
  step_breakdown: StepBreakdown[];
  recipe_matrix: Record<Implant, {step_sequence: number; resource_code: string; baseline_quantity: Quantity}[]>;
}
export interface LedgerRow {
  id: number;
  logged_at: string;
  order_code: string;
  step: Step;
  resource_name: string;
  lot_number_snapshot: string;
  station_code: string;
  unit: Unit;
  quantity_consumed: Quantity;
  operator_id: string;
}
