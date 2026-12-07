from collections import defaultdict
from contextlib import contextmanager
from datetime import timedelta
from decimal import Decimal

from django.core.paginator import Paginator
from django.db import connection, transaction
from django.db.models import Case, Count, Exists, F, OuterRef, Prefetch, Q, Subquery, Sum, TextField, When
from django.db.models.functions import Cast, Floor
from django.utils import timezone

from ...models import (
    Event, ExecutionStatus, ImplantPiece, ManufacturingOrder, OCCUPIED, OrderStepExecution,
    Priority, MaterialConsumptionLog, MaterialLot, Resource, Status, StepMaterialRequirement, WorkingStep,
)


from ...domain.inventory import allocatable_quantity
from ...domain.orders import is_overdue, step_is_bottleneck
from . import movements
from .records import get_row, latest_hold_ids


def order_queryset(history=False):
    hold_ids = latest_hold_ids(OuterRef("order_id"), OuterRef("step_id"))
    executions = OrderStepExecution.objects.select_related("step", "held_by").annotate(
        hold_id=Case(When(status=Status.ON_HOLD, then=Subquery(hold_ids[:1]))),
    ).order_by("step__sequence_number", "attempt_number")
    if not history:
        executions = executions.filter(status__in=[Status.QUEUED, *OCCUPIED])
    return ManufacturingOrder.objects.select_related("current_step").prefetch_related(
        Prefetch("step_executions", queryset=executions, to_attr="loaded_executions")
    )


def step_data(step):
    return {
        "sequence_number": step.sequence_number, "code": step.code, "name": step.name,
        "short_name": step.short_name, "max_concurrent_capacity": step.max_concurrent_capacity,
    }


def pools_with_allocatable_stock():
    free = F("lots__total_stock") - F("lots__consumed_total") - F("lots__reserved_quantity")
    usable_per_lot = Case(When(unit="units", then=Floor(free)), default=free)
    return Resource.objects.annotate(allocatable_unreserved=Sum(usable_per_lot, default=Decimal(0))).order_by("pk")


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


def requirements(order, pools, execution):
    active = execution is not None and order.status in OCCUPIED
    reserved_snapshot = execution.reserved_snapshot if active else {}
    recipe = {row["resource_code"]: row for row in order.recipe_snapshot
              if row["step_sequence"] == order.current_step.sequence_number}
    codes = [code for code, row in recipe.items() if not active or code in reserved_snapshot or row["timing"] == "COMPLETE"]
    result = []
    for code in dict.fromkeys([*codes, *reserved_snapshot]):
        pool = pools[code]
        reserved = reserved_snapshot.get(code)
        timing = recipe[code]["timing"] if code in recipe else "START"
        needed = Decimal(reserved if reserved is not None else recipe[code]["baseline_quantity"])
        start_deficit = order.status == Status.QUEUED and timing == "START"
        result.append({
            "resource_code": pool.code, "name": pool.name, "unit": pool.unit, "category": pool.category,
            "baseline_quantity": needed,
            "reserved_quantity": Decimal(reserved) if reserved is not None else None,
            "timing": timing,
            "active_lot_number": pool.active_lot_number,
            "reserved_lots": (execution.reserved_lots.get(code, {}) if code in reserved_snapshot else {}),
            "unreserved_available": pool.unreserved_available,
            "allocatable_unreserved": pool.allocatable_unreserved,
            "deficit": max(Decimal("0"), needed - pool.allocatable_unreserved) if start_deficit else Decimal("0"),
        })
    return result


def execution_data(execution):
    return {
        "id": execution.pk, "attempt_number": execution.attempt_number, "status": execution.status, "station_code": execution.station_code,
        "queued_at": execution.queued_at, "started_at": execution.started_at, "completed_at": execution.completed_at,
        "hold_id": execution.hold_id, "hold_reason": execution.hold_reason,
        "held_by_operator": execution.held_by.name if execution.held_by else execution.held_by_operator,
        "qa_verified": execution.qa_verified, "reserved_snapshot": execution.reserved_snapshot,
    }


def has_stock_deficit(order):
    return any(need["deficit"] > 0 for need in order["current_execution"]["requirements"])


def current_execution(order):
    return next((row for row in reversed(order.loaded_executions) if row.step_id == order.current_step_id), None)


def order_data(order, *, pools=None):
    execution = current_execution(order)
    details = execution_data(execution) if execution else None
    if details is not None and pools is not None and order.status != Status.DISPATCHED:
        details["requirements"] = requirements(order, pools, execution)
    return {
        "primary_material_name": next((pools[row["resource_code"]].name for row in order.recipe_snapshot
                                       if pools and pools[row["resource_code"]].category == "RAW_BIOMATERIAL"), None),
        "order_code": order.order_code, "case_reference": order.case_reference, "hospital_code": order.hospital_code,
        "implant_category": order.implant_category, "implant_name": order.implant_name,
        "priority": order.priority, "status": order.status, "current_step": step_data(order.current_step),
        "target_delivery_date": order.target_delivery_date, "udi_code": order.udi_code,
        "active_material_lot": order.active_material_lot, "created_at": order.created_at, "completed_at": order.completed_at,
        "overdue": is_overdue(order.status, order.target_delivery_date, timezone.localdate()),
        "current_execution": details,
    }


def floor_data():
    steps = steps_with_stations()
    pools = {pool.code: pool for pool in pools_with_allocatable_stock()}
    orders = list(order_queryset().exclude(status=Status.DISPATCHED))
    orders.sort(key=lambda order: (order.priority != Priority.URGENT, current_execution(order).queued_at, order.pk))
    grouped = defaultdict(list)
    for order in orders:
        grouped[order.current_step_id].append(order_data(order, pools=pools))
    columns = []
    for step in steps:
        cards = grouped[step.pk]
        active = [card for card in cards if card["status"] in OCCUPIED]
        queued = [card for card in cards if card["status"] == Status.QUEUED]
        occupied = [card["current_execution"]["station_code"] for card in active]
        held = {card["current_execution"]["station_code"] for card in active if card["status"] == Status.ON_HOLD}
        stations = list(step.stations.all())
        down = {station.code for station in stations if station.is_down}
        occupied_codes = set(occupied)
        unavailable = occupied_codes | down
        columns.append({
            **step_data(step), "occupied_stations": occupied,
            "available_stations": [station.code for station in stations if station.code not in unavailable],
            "down_stations": sorted(down),
            "active_orders": active, "queued_orders": queued, "active_count": len(cards),
            "hold_count": len(held),
            "is_bottleneck": step_is_bottleneck(
                has_queue=bool(queued),
                has_deficit=any(has_stock_deficit(order) for order in queued),
                has_priority_queue=any(order["priority"] == Priority.URGENT or order["overdue"] for order in queued),
                capacity=step.max_concurrent_capacity, occupied=occupied_codes,
                station_codes={station.code for station in stations}, held=held, down=down,
            ),
        })
    return columns, [pool_data(pool) for pool in pools.values()]


@contextmanager
def floor_snapshot():
    # A step can finish between the order, execution, stock and dispatch queries.
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        yield


@floor_snapshot()
def dashboard():
    steps, pools = floor_data()
    orders = [order for step in steps for order in [*step["active_orders"], *step["queued_orders"]]]
    orders.sort(key=lambda order: (order["status"] == Status.QUEUED,
                                   order["status"] != Status.ON_HOLD, order["priority"] != Priority.URGENT,
                                   order["current_step"]["sequence_number"]))
    overdue = sum(order["overdue"] for order in orders)
    today = timezone.localdate()
    due_before = today + timedelta(days=2)
    urgent_cases = {
        (order["hospital_code"], order["case_reference"]) for order in orders
        if order["priority"] == Priority.URGENT and today <= order["target_delivery_date"] < due_before
    }
    passed_qc = OrderStepExecution.objects.filter(
        order_id=OuterRef("pk"), step__code="qc-inspection", status=ExecutionStatus.COMPLETED, qa_verified=True,
    )
    dispatched = ManufacturingOrder.objects.filter(status=Status.DISPATCHED).aggregate(
        dispatched_count=Count("pk"),
        udi_generated_count=Count("udi_code", filter=~Q(udi_code="")),
        qc_passed_count=Count("pk", filter=Exists(passed_qc)),
    )
    return {
        "active_count": len(orders), "on_schedule_count": len(orders) - overdue, "overdue_count": overdue,
        "urgent_case_count": len(urgent_cases),
        "hold_count": sum(order["status"] == Status.ON_HOLD for order in orders),
        "stock_locked_count": sum(has_stock_deficit(order) for step in steps for order in step["queued_orders"]),
        "stage_counts": [step["active_count"] for step in steps],
        "active_reservations_summary": [{key: pool[key] for key in (
            "code", "name", "unit", "reserved_quantity", "unreserved_available")} for pool in pools],
        **dispatched,
        "udi_verified_count": dispatched["udi_generated_count"],
        "steps": steps, "active_orders": orders, "resource_pools": pools,
    }


@floor_snapshot()
def pipeline():
    steps, pools = floor_data()
    return {
        "steps": steps, "resource_pools": pools,
        "bottleneck_alerts": [step["sequence_number"] for step in steps if step["is_bottleneck"]],
        "hold_alerts": [order for step in steps for order in (*step["active_orders"], *step["queued_orders"])
                        if order["overdue"] or order["status"] == Status.ON_HOLD],
        "deficit_forecasts": [
            {"order_code": order["order_code"], "step_sequence": step["sequence_number"], **need}
            for step in steps for order in step["queued_orders"] for need in order["current_execution"]["requirements"]
            if need["deficit"] > 0
        ],
    }


def order_audit_data(order, pools):
    attempts = {}
    for execution in order.loaded_executions:
        if execution.started_at:
            attempts[(Event.STEP_STARTED, execution.step_id, execution.started_at)] = execution
        if execution.status == ExecutionStatus.COMPLETED:
            attempts[(Event.STEP_COMPLETED, execution.step_id, execution.completed_at)] = execution
        elif execution.status == ExecutionStatus.RETURNED:
            attempts[(Event.RETURNED_TO_QUEUE, execution.step_id, execution.completed_at)] = execution
        elif execution.status == ExecutionStatus.REWORKED:
            attempts[(Event.SENT_TO_REWORK, execution.step_id, execution.completed_at)] = execution

    deductions = defaultdict(list)
    for log in order.consumption_logs.select_related("resource").order_by("pk"):
        deductions[log.step_execution_id].append({
            "resource_code": log.resource.code, "name": log.resource.name, "quantity": log.quantity_consumed,
            "unit": log.resource.unit, "lot_number": log.lot_number_snapshot,
        })

    events = []
    for event in order.audit_events.select_related("step", "operator"):
        execution = attempts.get((event.event_type, event.step_id, event.created_at))
        lots = []
        if execution and event.event_type in (Event.STEP_STARTED, Event.RETURNED_TO_QUEUE):
            lots = [
                {"resource_code": code, "name": pools[code].name, "unit": pools[code].unit, "lot_number": number, "quantity": Decimal(amount)}
                for code, allocation in execution.reserved_lots.items() for number, amount in allocation.items()
            ]
        elif execution:
            lots = deductions[execution.pk]
        events.append({
            "id": event.pk, "event_type": event.event_type, "operator_id": event.operator_id,
            "operator_name": event.operator.name if event.operator else event.operator_code_snapshot,
            "title": event.title, "detail": event.detail, "station_code": execution.station_code if execution else None,
            "lots": lots,
            "resource_summary_badge": "" if event.resource_summary_badge == "No physical stock consumed at this stage"
            else event.resource_summary_badge,
            "created_at": event.created_at,
            "step": step_data(event.step) if event.step else None,
        })
    return events


def order_detail(order_code: str):
    order = get_row(order_queryset(history=True), order_code=order_code)
    steps = steps_with_stations()
    pools = {pool.code: pool for pool in pools_with_allocatable_stock()}
    payload = order_data(order, pools=pools)
    requirements_data = (payload["current_execution"] or {}).get("requirements", [])
    options = defaultdict(list)
    for lot in MaterialLot.objects.filter(resource__code__in=[row["resource_code"] for row in requirements_data]).select_related("resource"):
        options[lot.resource.code].append(lot)
    for row in requirements_data:
        row["lot_options"] = []
        for lot in options[row["resource_code"]]:
            reserved = Decimal(row["reserved_lots"].get(lot.lot_number, "0"))
            usable = allocatable_quantity(row["unit"], reserved + lot.unreserved_available)
            if usable:
                row["lot_options"].append({
                    "lot_number": lot.lot_number, "deductible_quantity": usable,
                    "unreserved_available": lot.unreserved_available,
                })
    occupied = set(OrderStepExecution.objects.filter(
        step_id=order.current_step_id, status__in=OCCUPIED).values_list("station_code", flat=True))
    current = next(step for step in steps if step.pk == order.current_step_id)
    latest = {row.step_id: row.status for row in order.loaded_executions}
    return {
        **payload,
        "stations": [{"code": station.code, "occupied": station.code in occupied, "is_down": station.is_down}
                     for station in current.stations.all()],
        "progress": [{**step_data(step), "status": latest.get(step.pk) if
                      step.sequence_number <= current.sequence_number else None} for step in steps],
        "audit_events": order_audit_data(order, pools),
    }


def analytics():
    steps = list(WorkingStep.objects.all())
    pools = list(pools_with_allocatable_stock().prefetch_related("lots"))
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
        matrix[row.implant_id].append({
            "step_sequence": row.step.sequence_number, "resource_code": row.resource.code,
            "baseline_quantity": row.baseline_quantity,
        })
    return {
        "resource_pools": [{
            **pool_data(pool), "allocatable_unreserved": pool.allocatable_unreserved,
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
        "implant_options": list(ImplantPiece.objects.filter(
            is_active=True, requirements__step__sequence_number=5, requirements__resource__code="UDI_KIT",
        ).values("code", "name")),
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


def paginate(queryset, page_number, page_size, transform):
    paginator = Paginator(queryset, page_size)
    page = paginator.get_page(page_number)
    return {"count": paginator.count, "page": page.number, "page_size": paginator.per_page,
            "page_count": paginator.num_pages, "results": [transform(row) for row in page]}


def orders_page(
    *, page: int, page_size: int, search: str = "", step: int | None = None,
    status: str | None = None, implant_category: str | None = None,
    priority: str | None = None, ordering: str | None = None,
):
    queryset = order_queryset()
    if step is not None:
        queryset = queryset.filter(current_step__sequence_number=step)
    if implant_category:
        queryset = queryset.filter(implant_category=implant_category)
    if priority:
        queryset = queryset.filter(priority=priority)
    if search:
        historical = MaterialConsumptionLog.objects.filter(order_id=OuterRef("pk"), lot_number_snapshot__icontains=search)
        reserved = OrderStepExecution.objects.filter(order_id=OuterRef("pk"), status__in=OCCUPIED).annotate(
            lots_text=Cast("reserved_lots", TextField()),
        ).filter(lots_text__icontains=search)
        queryset = queryset.filter(Q(order_code__icontains=search) | Q(case_reference__icontains=search) |
                                   Q(active_material_lot__icontains=search) | Q(udi_code__icontains=search) |
                                   Q(Exists(historical)) | Q(Exists(reserved)))
    counts = {row["status"]: row["total"] for row in queryset.order_by().values("status").annotate(total=Count("pk"))}
    if status:
        queryset = queryset.filter(status=status)
    default = ("current_step__sequence_number", F("completed_at").desc(nulls_first=True), "id")
    ordering = (ordering, "id") if ordering else default
    pools = {pool.code: pool for pool in pools_with_allocatable_stock()}
    known_pieces = dict(ManufacturingOrder.objects.order_by("implant_category", "-id").distinct("implant_category").values_list("implant_category", "implant_name"))
    known_pieces.update(ImplantPiece.objects.values_list("code", "name"))
    return {
        "implant_options": [{"code": code, "name": name} for code, name in known_pieces.items()],
        **paginate(queryset.order_by(*ordering), page, page_size, lambda order: order_data(order, pools=pools)),
        "facets": {"all": sum(counts.values()), "in_progress": counts.get(Status.IN_PROGRESS, 0),
                   "hold": counts.get(Status.ON_HOLD, 0), "queued": counts.get(Status.QUEUED, 0),
                   "dispatched": counts.get(Status.DISPATCHED, 0)},
    }


def ledger_page(
    *, page: int, page_size: int, search: str = "", step: int | None = None, resource: str | None = None,
):
    queryset = movements.annotated_consumptions().select_related("order", "step", "resource", "operator")
    if step is not None:
        queryset = queryset.filter(step__sequence_number=step)
    if resource:
        queryset = queryset.filter(resource__code=resource)
    if search:
        queryset = queryset.filter(Q(order__order_code__icontains=search) | Q(lot_number_snapshot__icontains=search) |
                                   Q(operator__name__icontains=search) | Q(operator_code_snapshot__icontains=search) | Q(station_code__icontains=search) |
                                   Q(resource__name__icontains=search))
    return paginate(queryset.order_by("-logged_at", "-pk"), page, page_size, ledger_data)


def movements_page(*, page: int, page_size: int, **filters):
    return paginate(movements.stock_movements(filters), page, page_size, dict)
