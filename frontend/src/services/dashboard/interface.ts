import type { Order } from '../order/interface';
import type { FloorStep } from '../pipeline/interface';
import type { Pool } from '../resource/interface';

export interface Dashboard {
  active_count: number;
  on_schedule_count: number;
  overdue_count: number;
  urgent_case_count: number;
  hold_count: number;
  stock_locked_count: number;
  qc_passed_count: number;
  stage_counts: number[];
  active_reservations_summary: Pick<
    Pool,
    'code' | 'name' | 'unit' | 'reserved_quantity' | 'unreserved_available'
  >[];
  dispatched_count: number;
  udi_generated_count: number;
  steps: FloorStep[];
  active_orders: Order[];
  resource_pools: Pool[];
}
