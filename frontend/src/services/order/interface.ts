import type { Page, Quantity, Step, Unit } from '../shared/interface';
import type { Pool, ResourceCode } from '../resource/interface';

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

export interface Requirement {
  allocatable_unreserved: Quantity;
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
  id: number;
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
  progress: (Step & {
    status: Status | 'COMPLETED' | 'REWORKED' | 'RETURNED' | null;
  })[];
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

export type OrdersPage = Page<Order> & {
  facets: Record<
    'all' | 'in_progress' | 'hold' | 'queued' | 'dispatched',
    number
  >;
};
