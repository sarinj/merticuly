from collections import defaultdict
from decimal import Decimal

from django.db.models import Prefetch, Sum
from django.utils import timezone

from .models import (
    ExecutionStatus, ManufacturingOrder, OCCUPIED, OrderAuditEvent, OrderStepExecution,
    Priority, MaterialConsumptionLog, MaterialLot, Resource, Status, StepMaterialRequirement, WorkingStep,
)


def order_queryset(history=False):
    executions = OrderStepExecution.objects.select_related("step", "held_by").order_by("step__sequence_number", "attempt_number")
    if not history:
        executions = executions.exclude(status__in=[ExecutionStatus.COMPLETED, ExecutionStatus.REWORKED])
    return ManufacturingOrder.objects.select_related("current_step").prefetch_related(
        Prefetch("step_executions", queryset=executions, to_attr="loaded_executions")
    )


def step_data(step):
    return {
        "sequence_number": step.sequence_number, "code": step.code, "name": step.name,
        "short_name": step.short_name, "max_concurrent_capacity": step.max_concurrent_capacity,
    }


def pool_data(pool):
    return {
        "code": pool.code, "name": pool.name, "category": pool.category, "unit": pool.unit,
        "total_stock": pool.total_stock, "consumed_total": pool.consumed_total,
        "reserved_quantity": pool.reserved_quantity, "available_stock": pool.available_stock,
        "unreserved_available": pool.unreserved_available,
        "low_stock_threshold": pool.low_stock_threshold, "active_lot_number": pool.active_lot_number,
        "low_stock": pool.unreserved_available < pool.low_stock_threshold,
    }


def steps_with_stations():
    return list(WorkingStep.objects.prefetch_related("stations"))


def recipes_by_step():
    recipes = defaultdict(list)
    rows = StepMaterialRequirement.objects.select_related("step", "resource").order_by("resource_id")
    for row in rows:
        recipes[(row.implant_category, row.step_id)].append(row)
    return recipes


def requirements(order, recipes, pools, execution):
    baseline = {row.resource.code: row.baseline_quantity for row in recipes[(order.implant_category, order.current_step_id)]}
    reserved_snapshot = execution.reserved_snapshot if execution and order.status in OCCUPIED else {}
    result = []
    codes = reserved_snapshot if order.status in OCCUPIED else baseline
    for code in codes:
        pool = pools[code]
        reserved = reserved_snapshot.get(code)
        needed = baseline.get(code, Decimal(reserved) if reserved is not None else Decimal("0"))
        result.append({
            "resource_code": pool.code, "name": pool.name, "unit": pool.unit, "category": pool.category,
            "baseline_quantity": needed,
            "reserved_quantity": Decimal(reserved) if reserved is not None else None,
            "active_lot_number": pool.active_lot_number,
            "reserved_lots": (execution.reserved_lots.get(code, {}) if code in reserved_snapshot else {}),
            "unreserved_available": pool.unreserved_available,
            "deficit": max(Decimal("0"), needed - pool.unreserved_available) if order.status == Status.QUEUED else Decimal("0"),
        })
    return result


def execution_data(execution):
    return {
        "attempt_number": execution.attempt_number, "status": execution.status, "station_code": execution.station_code,
        "queued_at": execution.queued_at, "started_at": execution.started_at, "completed_at": execution.completed_at,
        "hold_reason": execution.hold_reason, "held_by_operator": execution.held_by.name if execution.held_by else execution.held_by_operator,
        "qa_verified": execution.qa_verified, "reserved_snapshot": execution.reserved_snapshot,
    }


def current_execution(order):
    return next((row for row in reversed(order.loaded_executions) if row.step_id == order.current_step_id), None)


def order_data(order, *, recipes=None, pools=None):
    execution = current_execution(order)
    details = execution_data(execution) if execution else None
    if details is not None and recipes is not None and order.status != Status.DISPATCHED:
        details["requirements"] = requirements(order, recipes, pools, execution)
    return {
        "order_code": order.order_code, "case_reference": order.case_reference, "hospital_code": order.hospital_code,
        "implant_category": order.implant_category, "implant_name": order.get_implant_category_display(),
        "priority": order.priority, "status": order.status, "current_step": step_data(order.current_step),
        "target_delivery_date": order.target_delivery_date, "udi_code": order.udi_code,
        "active_material_lot": order.active_material_lot, "created_at": order.created_at, "completed_at": order.completed_at,
        "overdue": order.status != Status.DISPATCHED and order.target_delivery_date < timezone.localdate(),
        "current_execution": details,
    }


def floor_data():
    steps = steps_with_stations()
    pools = {pool.code: pool for pool in Resource.objects.all()}
    recipes = recipes_by_step()
    orders = list(order_queryset().exclude(status=Status.DISPATCHED))
    orders.sort(key=lambda order: (order.priority != Priority.URGENT, current_execution(order).queued_at, order.pk))
    grouped = defaultdict(list)
    for order in orders:
        grouped[order.current_step_id].append(order_data(order, recipes=recipes, pools=pools))
    columns = []
    for step in steps:
        cards = grouped[step.pk]
        active = [card for card in cards if card["status"] in OCCUPIED]
        queued = [card for card in cards if card["status"] == Status.QUEUED]
        occupied = [card["current_execution"]["station_code"] for card in active]
        columns.append({
            **step_data(step), "occupied_stations": occupied,
            "available_stations": [station.code for station in step.stations.all() if station.code not in occupied],
            "active_orders": active, "queued_orders": queued, "active_count": len(cards),
            "hold_count": sum(card["status"] == Status.ON_HOLD for card in active),
        })
    return columns, [pool_data(pool) for pool in pools.values()]


def dashboard():
    steps, pools = floor_data()
    orders = [order for step in steps for order in [*step["active_orders"], *step["queued_orders"]]]
    orders.sort(key=lambda order: (order["status"] == Status.QUEUED,
                                   order["status"] != Status.ON_HOLD, order["priority"] != Priority.URGENT,
                                   order["current_step"]["sequence_number"]))
    overdue = sum(order["overdue"] for order in orders)
    dispatched = ManufacturingOrder.objects.filter(status=Status.DISPATCHED)
    return {
        "active_count": len(orders), "on_schedule_count": len(orders) - overdue, "overdue_count": overdue,
        "stage_counts": [step["active_count"] for step in steps],
        "active_reservations_summary": [{key: pool[key] for key in (
            "code", "name", "unit", "reserved_quantity", "unreserved_available")} for pool in pools],
        "dispatched_count": dispatched.count(), "udi_verified_count": dispatched.exclude(udi_code__isnull=True).count(),
        "steps": steps, "active_orders": orders, "resource_pools": pools,
    }


def pipeline():
    steps, pools = floor_data()
    return {
        "steps": steps, "resource_pools": pools,
        "bottleneck_alerts": [step["sequence_number"] for step in steps
                             if len(step["occupied_stations"]) >= step["max_concurrent_capacity"] and step["queued_orders"]],
        "hold_alerts": [order for step in steps for order in (*step["active_orders"], *step["queued_orders"])
                        if order["overdue"] or order["status"] == Status.ON_HOLD],
        "deficit_forecasts": [
            {"order_code": order["order_code"], "step_sequence": step["sequence_number"], **need}
            for step in steps for order in step["queued_orders"] for need in order["current_execution"]["requirements"]
            if need["deficit"] > 0
        ],
    }


def order_detail(order):
    steps = steps_with_stations()
    pools = {pool.code: pool for pool in Resource.objects.all()}
    payload = order_data(order, recipes=recipes_by_step(), pools=pools)
    requirements_data = (payload["current_execution"] or {}).get("requirements", [])
    options = defaultdict(list)
    for lot in MaterialLot.objects.filter(resource__code__in=[row["resource_code"] for row in requirements_data]).select_related("resource"):
        options[lot.resource.code].append(lot)
    for row in requirements_data:
        row["lot_options"] = []
        for lot in options[row["resource_code"]]:
            reserved = Decimal(row["reserved_lots"].get(lot.lot_number, "0"))
            usable = reserved + lot.unreserved_available
            if usable:
                row["lot_options"].append({
                    "lot_number": lot.lot_number, "deductible_quantity": usable,
                    "unreserved_available": lot.unreserved_available,
                })
    occupied = set(OrderStepExecution.objects.filter(
        step_id=order.current_step_id, status__in=OCCUPIED).values_list("station_code", flat=True))
    current = next(step for step in steps if step.pk == order.current_step_id)
    events = OrderAuditEvent.objects.filter(order=order).select_related("step", "operator")
    latest = {row.step_id: row.status for row in order.loaded_executions}
    return {
        **payload,
        "stations": [{"code": station.code, "occupied": station.code in occupied} for station in current.stations.all()],
        "progress": [{**step_data(step), "status": latest.get(step.pk) if
                      step.sequence_number <= current.sequence_number else None} for step in steps],
        "audit_events": [{
            "id": event.pk, "event_type": event.event_type, "operator_id": event.operator_id,
            "operator_name": event.operator.name if event.operator else event.operator_code_snapshot, "title": event.title,
            "detail": event.detail,
            "resource_summary_badge": "" if event.resource_summary_badge == "No physical stock consumed at this stage"
            else event.resource_summary_badge,
            "created_at": event.created_at,
            "step": step_data(event.step) if event.step else None,
        } for event in events],
    }


def analytics():
    steps = list(WorkingStep.objects.all())
    pools = list(Resource.objects.prefetch_related("lots"))
    consumed = defaultdict(Decimal)
    reserved = defaultdict(Decimal)
    reservations = defaultdict(int)
    lot_reservations = defaultdict(int)
    for row in MaterialConsumptionLog.objects.values("step_id", "resource__code").annotate(total=Sum("quantity_consumed")):
        consumed[row["step_id"], row["resource__code"]] = row["total"]
    active = OrderStepExecution.objects.filter(status__in=OCCUPIED).values_list("step_id", "reserved_snapshot", "reserved_lots")
    for step_id, snapshot, allocations in active:
        for code, lots in allocations.items():
            for number in lots:
                lot_reservations[code, number] += 1
        for code, value in snapshot.items():
            reserved[step_id, code] += Decimal(value)
            reservations[step_id, code] += 1

    recipe_rows = StepMaterialRequirement.objects.select_related("step", "resource").order_by(
        "step__sequence_number", "resource_id")
    matrix = defaultdict(list)
    materials_by_step = defaultdict(set)
    steps_by_material = defaultdict(dict)
    for row in recipe_rows:
        materials_by_step[row.step_id].add(row.resource.code)
        steps_by_material[row.resource.code][row.step_id] = step_data(row.step)
        matrix[row.implant_category].append({
            "step_sequence": row.step.sequence_number, "resource_code": row.resource.code,
            "baseline_quantity": row.baseline_quantity,
        })
    return {
        "resource_pools": [{
            **pool_data(pool),
            "steps": list(steps_by_material[pool.code].values()),
            "reserved_count": sum(count for (_, code), count in reservations.items() if code == pool.code),
            "lots": [{
                "lot_number": lot.lot_number, "consumed_total": lot.consumed_total,
                "reserved_quantity": lot.reserved_quantity, "unreserved_available": lot.unreserved_available,
                "reserved_count": lot_reservations[pool.code, lot.lot_number],
                "closed": lot.total_stock == lot.consumed_total,
            } for lot in reversed(pool.lots.all())],
        } for pool in pools],
        "step_breakdown": [{
            "step": step_data(step),
            "material": [
                {"resource_code": pool.code, "name": pool.name, "unit": pool.unit,
                 "consumed": consumed[step.pk, pool.code], "reserved": reserved[step.pk, pool.code],
                 "reserved_count": reservations[step.pk, pool.code]}
                for pool in pools if pool.code in materials_by_step[step.pk]
                or (step.pk, pool.code) in consumed or (step.pk, pool.code) in reserved
            ],
        } for step in steps],
        "recipe_matrix": dict(matrix),
    }


def ledger_data(log):
    return {
        "id": log.pk, "logged_at": log.logged_at, "order_code": log.order.order_code, "step": step_data(log.step),
        "resource_code": log.resource.code, "resource_name": log.resource.name, "unit": log.resource.unit,
        "quantity_consumed": log.quantity_consumed, "station_code": log.station_code,
        "lot_number_snapshot": log.lot_number_snapshot, "operator_id": log.operator_id,
        "operator_name": log.operator.name if log.operator else log.operator_code_snapshot,
        "split_index": log.split_index, "split_count": log.split_count, "lot_closed": log.lot_closed,
    }
