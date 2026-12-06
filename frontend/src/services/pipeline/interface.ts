import type { Order, Requirement } from '../order/interface';
import type { Pool } from '../resource/interface';
import type { Step } from '../shared/interface';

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
