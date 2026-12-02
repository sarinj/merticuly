from collections import defaultdict
from decimal import Decimal

from django.db.models import Prefetch, Sum
from django.utils import timezone

from .models import (
    ExecutionStatus, ManufacturingOrder, OCCUPIED, OrderAuditEvent, OrderStepExecution,
    Priority, ResourceCategory, ResourceConsumptionLog, ResourcePool, Status, StepResourceRequirement, WorkingStep,
)


def order_queryset(history=False):
    executions = OrderStepExecution.objects.select_related("step").order_by("step__sequence_number", "attempt_number")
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
        "total_capacity": pool.total_capacity, "consumed_quantity": pool.consumed_quantity,
        "reserved_quantity": pool.reserved_quantity, "unreserved_available": pool.unreserved_available,
        "low_stock_threshold": pool.low_stock_threshold, "active_lot_number": pool.active_lot_number,
        "low_stock": pool.unreserved_available < pool.low_stock_threshold,
    }


def steps_with_stations():
    return list(WorkingStep.objects.prefetch_related("stations"))


def recipes_by_step():
    recipes = defaultdict(list)
    rows = StepResourceRequirement.objects.select_related("step", "resource").order_by("resource_id")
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
            "unreserved_available": pool.unreserved_available,
            "deficit": max(Decimal("0"), needed - pool.unreserved_available) if order.status == Status.QUEUED else Decimal("0"),
        })
    return result


def execution_data(execution):
    return {
        "attempt_number": execution.attempt_number, "status": execution.status, "station_code": execution.station_code,
        "queued_at": execution.queued_at, "started_at": execution.started_at, "completed_at": execution.completed_at,
        "hold_reason": execution.hold_reason, "held_by_operator": execution.held_by_operator,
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
    pools = {pool.code: pool for pool in ResourcePool.objects.all()}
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
    pools = {pool.code: pool for pool in ResourcePool.objects.all()}
    payload = order_data(order, recipes=recipes_by_step(), pools=pools)
    occupied = set(OrderStepExecution.objects.filter(
        step_id=order.current_step_id, status__in=OCCUPIED).values_list("station_code", flat=True))
    current = next(step for step in steps if step.pk == order.current_step_id)
    events = OrderAuditEvent.objects.filter(order=order).select_related("step")
    latest = {row.step_id: row.status for row in order.loaded_executions}
    return {
        **payload,
        "stations": [{"code": station.code, "occupied": station.code in occupied} for station in current.stations.all()],
        "progress": [{**step_data(step), "status": latest.get(step.pk) if
                      step.sequence_number <= current.sequence_number else None} for step in steps],
        "audit_events": [{
            "id": event.pk, "event_type": event.event_type, "operator_id": event.operator_id, "title": event.title,
            "detail": event.detail, "resource_summary_badge": event.resource_summary_badge, "created_at": event.created_at,
            "step": step_data(event.step) if event.step else None,
        } for event in events],
    }


def analytics():
    steps = list(WorkingStep.objects.all())
    pools = list(ResourcePool.objects.all())
    pools_by_code = {pool.code: pool for pool in pools}
    consumed = defaultdict(lambda: Decimal("0"))
    reserved = defaultdict(lambda: Decimal("0"))
    for row in ResourceConsumptionLog.objects.values("step_id", "resource__code").annotate(total=Sum("quantity_consumed")):
        consumed[row["step_id"], row["resource__code"]] = row["total"]
    for step_id, snapshot in OrderStepExecution.objects.filter(status__in=OCCUPIED).values_list("step_id", "reserved_snapshot"):
        for code, value in snapshot.items():
            reserved[step_id, code] += Decimal(value)

    def balance(step, codes, unit):
        return {"unit": unit, "consumed": sum(consumed[step.pk, code] for code in codes),
                "reserved": sum(reserved[step.pk, code] for code in codes)}

    recipe_rows = StepResourceRequirement.objects.select_related("step", "resource").order_by(
        "step__sequence_number", "resource_id")
    matrix = defaultdict(list)
    for row in recipe_rows:
        matrix[row.implant_category].append({
            "step_sequence": row.step.sequence_number, "resource_code": row.resource.code,
            "baseline_quantity": row.baseline_quantity,
        })
    return {
        "resource_pools": [pool_data(pool) for pool in pools],
        "step_breakdown": [{
            "step": step_data(step),
            "material": [balance(step, [p.code for p in pools if p.unit == unit], unit)
                         for unit in ("g", "units")
                         if unit == ("units" if step.sequence_number == 5 else "g") or
                         any((consumed[step.pk, p.code] or reserved[step.pk, p.code]) for p in pools if p.unit == unit)],
            "machine_hrs": balance(step, [code for code, p in pools_by_code.items() if p.category == ResourceCategory.MACHINE], "hrs"),
            "labor_hrs": balance(step, [code for code, p in pools_by_code.items() if p.category == ResourceCategory.LABOR], "hrs"),
        } for step in steps],
        "recipe_matrix": dict(matrix),
    }


def ledger_data(log):
    return {
        "id": log.pk, "logged_at": log.logged_at, "order_code": log.order.order_code, "step": step_data(log.step),
        "resource_code": log.resource.code, "resource_name": log.resource.name, "unit": log.resource.unit,
        "quantity_consumed": log.quantity_consumed, "station_code": log.station_code,
        "lot_number_snapshot": log.lot_number_snapshot, "operator_id": log.operator_id,
    }
