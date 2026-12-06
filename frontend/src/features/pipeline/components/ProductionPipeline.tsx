'use client';

import {
  ArrowRight,
  ChevronRight,
  FlaskConical,
  Layers,
  TriangleAlert,
} from 'lucide-react';
import { materialShortNames } from '@/services/resource/interface';
import { Status, type Order } from '@/services/order/interface';
import type { FloorStep, Pipeline } from '@/services/pipeline/interface';
import { usePipelineQuery } from '@/services/pipeline/query/usePipelineQuery';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { Button } from '@/components/ui/button';
import {
  amount,
  Badge,
  Elapsed,
  PageHeading,
  QueryMessage,
  stageTone,
} from '@/components/ui/mes';

interface AlertsProps {
  data: Pipeline;
}

function Alerts({ data }: AlertsProps) {
  const occupied = data.steps.flatMap((step) => step.active_orders);
  const queued = data.steps.flatMap((step) => step.queued_orders);
  const urgent = occupied.filter((order) => order.priority === 'URGENT').length;
  const holds = occupied.filter(
    (order) => order.status === Status.ON_HOLD
  ).length;
  const bottlenecks = data.steps.filter((step) => step.is_bottleneck);
  return (
    <section className="alerts-grid" aria-label="Operational alerts">
      <article className="panel alert-card">
        <div className="section-heading">
          <h3>Active Orders in Flight</h3>
          <Layers size={15} className="text-primary" />
        </div>
        <strong>
          {occupied.length + queued.length} Orders · {urgent} Active Urgent
        </strong>
        <small className="mono">
          {occupied.length - holds} in active slots · {queued.length} queued ·{' '}
          {holds} hold
        </small>
      </article>
      <article
        className={`panel alert-card ${bottlenecks.length ? 'alert-danger' : ''}`}
      >
        <div className="section-heading">
          <h3>Active Bottleneck</h3>
          <TriangleAlert size={15} />
        </div>
        {bottlenecks.length ? (
          bottlenecks.map((step) => (
            <div key={step.code}>
              <strong>
                Step {step.sequence_number}: {step.short_name} —{' '}
                {step.occupied_stations.length}/{step.max_concurrent_capacity}{' '}
                Busy
              </strong>
              <small className="mono">
                {step.queued_orders.length} queued ·{' '}
                {
                  data.deficit_forecasts.filter(
                    (row) => row.step_sequence === step.sequence_number
                  ).length
                }{' '}
                stock locks
                {step.down_stations.length > 0 &&
                  ` · ${step.down_stations.length} down`}
              </small>
            </div>
          ))
        ) : (
          <strong>No active bottlenecks</strong>
        )}
      </article>
      <article className="panel alert-card">
        <div className="section-heading">
          <h3>Quality &amp; SLA Watch</h3>
          {!!holds && <Badge tone="amber">{holds} Hold</Badge>}
        </div>
        {data.hold_alerts.length ? (
          data.hold_alerts.map((order) => (
            <div key={order.order_code}>
              <strong>
                {order.order_code} ·{' '}
                {order.overdue ? 'Overdue' : 'Quality Hold'}
              </strong>
              <small className="mono">
                Step {order.current_step.sequence_number}
                {order.current_execution?.hold_reason &&
                  ` · ${order.current_execution.hold_reason}`}
              </small>
            </div>
          ))
        ) : (
          <strong>No holds or overdue orders</strong>
        )}
      </article>
      <article
        className={`panel alert-card ${data.deficit_forecasts.length ? 'alert-warning' : ''}`}
      >
        <div className="section-heading">
          <h3>Material Forecast</h3>
          <FlaskConical size={15} />
        </div>
        {data.deficit_forecasts.length ? (
          data.deficit_forecasts.map((row) => (
            <div key={`${row.order_code}-${row.resource_code}`}>
              <strong>
                {row.name}: −{amount(row.deficit, row.unit)} Deficit (
                {row.order_code})
              </strong>
              <small className="mono">
                {amount(row.unreserved_available, row.unit)} Avail vs{' '}
                {amount(row.baseline_quantity, row.unit)} Req
                {row.active_lot_number && ` · ${row.active_lot_number}`}
              </small>
            </div>
          ))
        ) : (
          <strong>No queued orders short on stock</strong>
        )}
      </article>
    </section>
  );
}

const implantShort = {
  CRANIAL_TI: 'Cranial Plate',
  MANDIBULAR_TI: 'Mandibular Plate',
  ORBITAL_TI: 'Orbital Floor Mesh',
  CRANIAL_PEEK: 'PEEK Prosthesis',
};

interface PipelineOrderProps {
  order: Order;
  stationDown?: boolean;
}

function PipelineOrder({ order, stationDown = false }: PipelineOrderProps) {
  const open = useOpenOrder();
  const execution = order.current_execution;
  const queued = order.status === Status.QUEUED;
  const hold = order.status === Status.ON_HOLD;
  const requirements = execution?.requirements ?? [];
  const locked = requirements.some((row) => Number(row.deficit) > 0);
  return (
    <article
      className={`pipeline-order ${hold ? 'held' : ''} ${queued ? 'queued' : ''} ${locked ? 'locked' : ''}`}
    >
      <div className="section-heading">
        <Badge
          tone={
            hold
              ? 'amber'
              : queued
                ? 'neutral'
                : stageTone(order.current_step.sequence_number)
          }
        >
          {queued ? (
            'Queued'
          ) : (
            <span className="mono">{execution?.station_code}</span>
          )}
        </Badge>
        <small className={order.overdue ? 'text-danger' : 'muted'}>
          {order.overdue && 'Overdue · '}
          <Elapsed order={order} />
        </small>
      </div>
      <div className="pipeline-order-id">
        <button
          className="order-link mono"
          onClick={() => open(order.order_code)}
        >
          {order.order_code}
        </button>{' '}
        · {implantShort[order.implant_category]}
      </div>
      <div className="resource-pills">
        {order.priority === 'URGENT' && <Badge tone="red">Urgent</Badge>}
        {stationDown && <Badge tone="red">Station Down</Badge>}
        {hold && execution?.hold_reason && (
          <Badge tone="amber">{execution.hold_reason}</Badge>
        )}
        {queued && !requirements.length && (
          <span>
            Step {order.current_step.sequence_number}:{' '}
            {order.current_step.sequence_number === 1
              ? 'Digital CAD'
              : 'CMM Check'}
          </span>
        )}
        {requirements.map((row) => (
          <span
            className={Number(row.deficit) > 0 ? 'deficit' : undefined}
            key={row.resource_code}
          >
            {Number(row.deficit) > 0 && 'Needs '}
            {row.unit === 'units'
              ? Number(row.reserved_quantity ?? row.baseline_quantity)
              : amount(
                  row.reserved_quantity ?? row.baseline_quantity,
                  row.unit
                )}{' '}
            {row.resource_code === 'TI_POWDER' && Number(row.deficit) > 0
              ? 'Ti'
              : materialShortNames[row.resource_code]}
            {!queued && ' Reserved'}
            {Number(row.deficit) > 0 &&
              ` (−${amount(row.deficit, row.unit)} Deficit)`}
          </span>
        ))}
      </div>
      <Button
        size="small"
        variant={
          hold
            ? 'warning'
            : order.priority === 'URGENT' && !queued
              ? 'primary'
              : 'outline'
        }
        onClick={() => open(order.order_code)}
      >
        {hold ? 'Resolve Hold' : queued ? 'Start Step' : 'Complete & Advance'}
        {!queued && <ArrowRight size={13} />}
      </Button>
    </article>
  );
}

interface StepColumnProps {
  step: FloorStep;
  last: boolean;
}

function StepColumn({ step, last }: StepColumnProps) {
  const bottleneck = step.is_bottleneck;
  return (
    <section
      id={step.code}
      className={`panel step-column ${bottleneck ? 'bottleneck' : ''}`}
    >
      <header>
        <h2>
          {step.sequence_number}.{' '}
          {step.sequence_number === 3 ? 'Post-Processing' : step.name}
        </h2>
        <small
          className={`mono ${bottleneck ? 'text-danger' : step.hold_count ? 'text-warning' : step.sequence_number === 3 ? 'text-violet' : step.sequence_number === 1 ? 'muted' : 'text-success'}`}
        >
          {step.occupied_stations.length} / {step.max_concurrent_capacity}{' '}
          Stations {step.hold_count ? 'Occupied' : 'Active'}
        </small>
        <div>
          <Badge
            tone={bottleneck ? 'red' : step.hold_count ? 'amber' : 'neutral'}
          >
            {step.hold_count ? `${step.hold_count} Hold · ` : ''}+
            {step.queued_orders.length} Queued
          </Badge>
        </div>
        {!last && (
          <span className="board-arrow" aria-hidden="true">
            <ChevronRight size={14} />
          </span>
        )}
      </header>
      <div className="step-cards station-zone">
        <h3 className="step-zone-heading">
          Station Slots{' '}
          <span className="mono">
            {step.hold_count > 0
              ? `${step.hold_count} Hold`
              : step.occupied_stations.length}
          </span>
        </h3>
        {step.active_orders.map((order) => (
          <PipelineOrder
            key={order.order_code}
            order={order}
            stationDown={step.down_stations.includes(
              order.current_execution?.station_code ?? ''
            )}
          />
        ))}
        {step.available_stations.map((station) => (
          <div className="idle-station" key={station}>
            <span>
              <i />
              {station}
            </span>
            <small className="mono">
              {step.hold_count ? 'Standby' : 'Available'}
            </small>
          </div>
        ))}
        {step.down_stations
          .filter((station) => !step.occupied_stations.includes(station))
          .map((station) => (
            <div className="idle-station down-station" key={station}>
              <span>
                <i />
                {station}
              </span>
              <small className="mono">Down</small>
            </div>
          ))}
      </div>
      <div className="step-cards queue-zone">
        <h3 className="step-zone-heading">
          Waiting in Queue{' '}
          <span className="mono">{step.queued_orders.length}</span>
        </h3>
        {step.queued_orders.length > 0 ? (
          step.queued_orders.map((order) => (
            <PipelineOrder key={order.order_code} order={order} />
          ))
        ) : (
          <p className="empty-queue">No orders waiting</p>
        )}
      </div>
    </section>
  );
}

export function ProductionPipeline() {
  const query = usePipelineQuery();
  const data = query.data;
  return (
    <div className="page pipeline-page">
      <PageHeading
        title="Sequential Production Pipeline"
        subtitle="Live station slots, queued orders, and bottleneck alerts across Steps 1–5."
      />
      {data ? (
        <>
          <ul
            className="panel process-legend"
            aria-label="Process board border legend"
          >
            <li className="legend-bottleneck">
              Bottleneck (Urgent, Deficit, or Zero Slots)
            </li>
            <li className="legend-hold">Hold (QC / SLA)</li>
            <li className="legend-queue">Normal Queue</li>
          </ul>
          <Alerts data={data} />
          <div className="board" aria-label="Sequential process board">
            {data.steps.map((step, index) => (
              <StepColumn
                key={step.code}
                step={step}
                last={index === data.steps.length - 1}
              />
            ))}
          </div>
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
