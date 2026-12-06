'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Archive, ArrowRight, BadgeCheck, Workflow } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { Status, type Order } from '@/services/order/interface';
import type { Dashboard } from '@/services/dashboard/interface';
import type { FloorStep } from '@/services/pipeline/interface';
import { useDashboardQuery } from '@/services/dashboard/query/useDashboardQuery';
import { useOpenOrder } from '@/hooks/useOpenOrder';
import { DashboardPool } from './DashboardPool';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/DataTable';
import {
  actionLabel,
  amount,
  Badge,
  Elapsed,
  PageHeading,
  QueryMessage,
  stageTone,
} from '@/components/ui/mes';

interface MetricsProps {
  data: Dashboard;
}

function Metrics({ data }: MetricsProps) {
  const pools = data.active_reservations_summary;
  const rawMaterials = pools.filter((pool) => pool.unit === 'g');
  const rawSummary = rawMaterials
    .filter((pool) => Number(pool.reserved_quantity) > 0)
    .map(
      (pool) =>
        `${amount(pool.reserved_quantity, pool.unit)} ${pool.code === 'TI_POWDER' ? 'Ti' : 'PEEK'}`
    );
  const kits = pools
    .filter((pool) => pool.unit === 'units')
    .reduce((total, pool) => total + Number(pool.reserved_quantity), 0);
  const reservationSummary = [
    ...rawSummary,
    `${kits} ${kits === 1 ? 'Kit' : 'Kits'}`,
  ].join(' · ');
  const availability = rawMaterials
    .map(
      (pool) =>
        `${amount(pool.unreserved_available, pool.unit)} ${pool.code === 'TI_POWDER' ? 'Ti Unreserved' : 'PEEK Avail'}`
    )
    .join(' · ');
  const largestStage = Math.max(...data.stage_counts, 1);
  const verified = data.dispatched_count
    ? Math.round((data.udi_verified_count / data.dispatched_count) * 100)
    : 0;
  return (
    <section className="metrics-grid" aria-label="Manufacturing KPIs">
      <article className="panel metric">
        <div className="section-heading">
          <h3>Total Active Orders</h3>
          <Workflow size={16} className="text-primary" />
        </div>
        <div className="metric-bottom">
          <strong>{data.active_count}</strong>
          <small>
            <span className="text-success">
              {data.on_schedule_count} On Schedule
            </span>{' '}
            · <span className="text-warning">{data.overdue_count} Overdue</span>
          </small>
        </div>
      </article>
      <article className="panel metric">
        <div className="section-heading">
          <h3>Orders by Stage</h3>
          <small className="mono">S1–S5</small>
        </div>
        <div className="stage-chart" aria-label="Orders by stage">
          {data.stage_counts.map((count, index) => (
            <div key={index} title={`Step ${index + 1}: ${count}`}>
              <div>
                <i style={{ height: `${(count / largestStage) * 100}%` }} />
              </div>
              <small className="mono">{count}</small>
            </div>
          ))}
        </div>
      </article>
      <article className="panel metric reservations">
        <div className="section-heading">
          <h3>Active Material Reservations</h3>
          <Archive size={16} className="text-primary" />
        </div>
        <div>
          <strong className="mono">{reservationSummary}</strong>
          <small className="mono">{availability}</small>
        </div>
      </article>
      <article className="panel metric">
        <div className="section-heading">
          <h3>Completed &amp; Dispatched</h3>
          <BadgeCheck size={16} className="text-success" />
        </div>
        <div className="metric-bottom">
          <strong>{data.dispatched_count}</strong>
          <Badge tone="green">{verified}% UDI Verified</Badge>
        </div>
      </article>
    </section>
  );
}

interface CapacityStripProps {
  steps: FloorStep[];
}

function CapacityStrip({ steps }: CapacityStripProps) {
  return (
    <section>
      <div className="section-heading">
        <h2>5-Step Sequential Pipeline Capacity</h2>
        <Link className="text-link" href="/pipeline">
          Open Process Board <ArrowRight size={15} />
        </Link>
      </div>
      <div className="capacity-grid">
        {steps.map((step) => {
          const occupied = step.occupied_stations.length;
          return (
            <Link
              href={`/pipeline#${step.code}`}
              className={`panel capacity-card ${step.is_bottleneck ? 'bottleneck' : ''} ${step.hold_count ? 'has-hold' : ''}`}
              key={step.code}
            >
              <div className="section-heading">
                <small>STEP {step.sequence_number}</small>
                <span className="mono">{step.active_count}</span>
              </div>
              <strong>
                {step.sequence_number === 3 ? 'Post-Processing' : step.name}
              </strong>
              <div className="capacity-bar">
                <i
                  style={{
                    width: `${(occupied / step.max_concurrent_capacity) * 100}%`,
                  }}
                />
              </div>
              <small className="mono">
                {occupied}/{step.max_concurrent_capacity}{' '}
                {step.hold_count ? 'Occupied' : 'Active'} ·{' '}
                {step.hold_count ? `${step.hold_count} Hold` : ''}
                {(!step.hold_count || step.queued_orders.length > 0) &&
                  `${step.hold_count ? ' · ' : ''}+${step.queued_orders.length} Queued`}
              </small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

interface DashboardLiveOrdersTableProps {
  orders: Order[];
}

function DashboardLiveOrdersTable({ orders }: DashboardLiveOrdersTableProps) {
  const [filter, setFilter] = useState('all');
  const open = useOpenOrder();
  const visible = orders.filter(
    (order) =>
      filter === 'all' ||
      (filter === 'urgent'
        ? order.priority === 'URGENT'
        : order.status === Status.ON_HOLD)
  );
  const columns = useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: 'order_code',
        header: 'Order ID',
        cell: ({ row }) => (
          <button
            className="order-link mono"
            onClick={() => open(row.original.order_code)}
          >
            {row.original.order_code}
          </button>
        ),
      },
      {
        accessorKey: 'case_reference',
        header: 'Case Ref',
        cell: ({ row }) => (
          <small className="mono whitespace-nowrap">
            {row.original.case_reference}
          </small>
        ),
      },
      { accessorKey: 'implant_name', header: 'Implant Category' },
      {
        id: 'stage',
        header: 'Current Step',
        cell: ({ row: { original: order } }) => (
          <Badge
            tone={
              order.status === Status.ON_HOLD
                ? 'amber'
                : order.status === Status.QUEUED
                  ? 'neutral'
                  : stageTone(order.current_step.sequence_number)
            }
          >
            Step {order.current_step.sequence_number} ·{' '}
            {order.status === Status.QUEUED
              ? 'Queued'
              : order.current_step.short_name}
            {order.status === Status.ON_HOLD && ' Hold'}
          </Badge>
        ),
      },
      {
        accessorKey: 'priority',
        header: 'Priority',
        cell: ({ row }) => (
          <Badge tone={row.original.priority === 'URGENT' ? 'red' : 'neutral'}>
            {row.original.priority === 'URGENT' ? 'Urgent' : 'Standard'}
          </Badge>
        ),
      },
      {
        id: 'elapsed',
        header: 'Elapsed',
        cell: ({ row }) => <Elapsed order={row.original} />,
      },
      {
        id: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="small"
            aria-label={actionLabel(row.original)}
            onClick={() => open(row.original.order_code)}
          >
            <ArrowRight size={14} aria-hidden="true" />
          </Button>
        ),
      },
    ],
    [open]
  );

  return (
    <section className="min-w-0 dashboard-orders">
      <div className="section-heading">
        <h2>Live Manufacturing Orders</h2>
        <div className="quick-filters">
          {[
            ['all', `All (${orders.length})`],
            ['urgent', 'Urgent Surgery'],
            ['hold', 'Quality Hold'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <DataTable
        columns={columns}
        data={visible}
        label="Live Manufacturing Orders"
      />
    </section>
  );
}

export function DashboardOverview() {
  const query = useDashboardQuery();
  const data = query.data;
  return (
    <div className="page dashboard-page">
      <PageHeading
        title="Executive & Shop-Floor Overview"
        subtitle={
          data
            ? `End-to-end traceability across ${data.active_count + data.dispatched_count} manufacturing orders and discrete material allocation.`
            : 'Manufacturing traceability and material allocation.'
        }
      />
      {data ? (
        <>
          <Metrics data={data} />
          <CapacityStrip steps={data.steps} />
          <div className="dashboard-split">
            <DashboardLiveOrdersTable orders={data.active_orders} />
            <section className="panel dashboard-allocation">
              <div className="section-heading">
                <div>
                  <h2>Material Pool Allocation</h2>
                  <p className="muted">Consumed · Reserved · Unreserved</p>
                </div>
                <Link href="/resources" className="text-link">
                  Analytics
                </Link>
              </div>
              {data.resource_pools.map((pool) => (
                <DashboardPool key={pool.code} pool={pool} />
              ))}
            </section>
          </div>
        </>
      ) : (
        <QueryMessage error={query.error} retry={() => void query.refetch()} />
      )}
    </div>
  );
}
