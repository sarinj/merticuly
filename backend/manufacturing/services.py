from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.db.models import Max
from django.db.models.functions import Length
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from config.errors import Conflict
from .models import (
    Event, ExecutionStatus, ManufacturingOrder, OCCUPIED, OrderAuditEvent,
    OrderStepExecution, ResourceCategory, MaterialConsumptionLog, MaterialLot, Resource,
    ResourceReplenishmentLog, Station, Status, StepMaterialRequirement, StockAdjustment, WorkingStep,
)


def audit(order, event, step, detail, operator=None, summary="", *, at=None):
    return OrderAuditEvent.objects.create(
        order=order, event_type=event, step=step, title=event.label, detail=detail,
        operator=operator, operator_code_snapshot=operator.operator_code if operator else "", resource_summary_badge=summary, created_at=at or timezone.now(),
    )


def queue(order, step, *, at=None):
    last = order.step_executions.filter(step=step).aggregate(last=Max("attempt_number"))["last"]
    return OrderStepExecution.objects.create(order=order, step=step, attempt_number=(last or 0) + 1, queued_at=at or timezone.now())


def lock_order(code, expected):
    order = get_object_or_404(ManufacturingOrder.objects.select_for_update(), order_code=code)
    if order.status != expected:
        raise Conflict(f"This action requires an order in {expected.label} status.", code="invalid_state")
    step = WorkingStep.objects.select_for_update(no_key=True).get(pk=order.current_step_id)
    execution = order.step_executions.select_for_update().get(step=step, status=expected)
    return order, step, execution


def lock_pools(codes):
    return Resource.objects.select_for_update().filter(code__in=codes).order_by("pk")


def lock_lots(pools):
    result = defaultdict(list)
    for lot in MaterialLot.objects.select_for_update().filter(resource__in=pools):
        result[lot.resource_id].append(lot)
    return result


def allocate_fifo(lots, quantity, reserved=None):
    allocation = {}
    remaining = quantity
    # A legacy request without lot IDs consumes its reserved amounts first.
    if reserved:
        for lot in lots:
            amount = min(remaining, reserved.get(lot.lot_number, Decimal(0)))
            if amount:
                allocation[lot.lot_number] = amount
                remaining -= amount
    for lot in lots:
        if not remaining:
            break
        amount = min(remaining, lot.unreserved_available)
        if amount:
            allocation[lot.lot_number] = allocation.get(lot.lot_number, Decimal(0)) + amount
            remaining -= amount
    return allocation, remaining


def lot_deductions(pool, lots, rows, reserved):
    if len(rows) == 1 and "lot_number" not in rows[0]:
        allocation, shortage = allocate_fifo(lots, rows[0]["actual_quantity"], reserved)
        if shortage:
            raise Conflict(f"Insufficient unreserved stock for {pool.name} overage.", code="stock_deficit")
        return allocation
    allocation = {}
    eligible = {lot.lot_number: lot for lot in lots}
    for row in rows:
        number = row.get("lot_number")
        if number not in eligible or number in allocation:
            raise ValidationError({"consumptions": "Select a distinct lot belonging to the material for each quantity."})
        amount = row["actual_quantity"]
        usable = eligible[number].unreserved_available + reserved.get(number, Decimal(0))
        if amount > usable:
            raise Conflict(f"Lot {number} has only {usable:g} {pool.unit} available to this step.", code="stock_deficit")
        allocation[number] = amount
    return allocation


def release_lot_reservations(lots, reserved):
    for lot in lots:
        amount = reserved.get(lot.lot_number, Decimal(0))
        if amount:
            lot.reserved_quantity -= amount
            lot.save(update_fields=["reserved_quantity"])


def resource_summary(pools, quantities):
    return " · ".join(f"{quantities[pool.code]:g} {pool.unit} {pool.name}" for pool in pools)


@transaction.atomic
def create_order(*, operator=None, order_code=None, at=None, **values):
    first = WorkingStep.objects.select_for_update(no_key=True).get(sequence_number=1)
    if order_code is None:
        prefix = f"ORD-{timezone.localdate().year}-"
        last = (ManufacturingOrder.objects.filter(order_code__startswith=prefix)
                .order_by(Length("order_code").desc(), "-order_code").values_list("order_code", flat=True).first())
        number = int(last.rsplit("-", 1)[1]) + 1 if last else 1
        order_code = f"{prefix}{number:03}"
    now = at or timezone.now()
    order = ManufacturingOrder.objects.create(order_code=order_code, current_step=first, created_at=now, **values)
    queue(order, first, at=now)
    audit(order, Event.ORDER_CREATED, first, f"{order.case_reference} queued for {first.name}.", operator, at=now)
    return order


@transaction.atomic
def start_step(order_code, station_code, operator, *, at=None):
    order, step, execution = lock_order(order_code, Status.QUEUED)
    station = Station.objects.select_for_update().filter(step=step, code=station_code).first()
    if station is None:
        raise ValidationError({"station_code": "Select a station belonging to the current step."})
    occupied = step.executions.filter(status__in=OCCUPIED)
    if station.is_down:
        raise Conflict("The selected station is down.", code="station_unavailable")
    if occupied.filter(station_code=station_code).exists() or occupied.count() >= step.max_concurrent_capacity:
        raise Conflict("The selected station or step is at capacity.", code="station_unavailable")

    baseline = dict(StepMaterialRequirement.objects.filter(
        step=step, implant_category=order.implant_category,
    ).values_list("resource__code", "baseline_quantity"))
    pools = list(lock_pools(baseline))
    lots_by_pool = lock_lots(pools)
    snapshots = {}
    for pool in pools:
        lots = lots_by_pool[pool.pk]
        allocation, deficit = allocate_fifo(lots, baseline[pool.code])
        if deficit:
            raise Conflict(f"{pool.name} is short by {deficit:g} {pool.unit}.", code="stock_deficit")
        for lot in lots:
            if amount := allocation.get(lot.lot_number):
                lot.reserved_quantity += amount
                lot.save(update_fields=["reserved_quantity"])
        pool.reserved_quantity += baseline[pool.code]
        pool.save(update_fields=["reserved_quantity"])
        snapshots[pool.code] = {number: str(amount) for number, amount in allocation.items()}
        if pool.category == ResourceCategory.RAW_BIOMATERIAL:
            order.active_material_lot = next(iter(allocation))
    execution.reserved_snapshot = {code: str(value) for code, value in baseline.items()}
    execution.reserved_lots = snapshots
    execution.station_code = station.code
    execution.started_at = at or timezone.now()
    execution.started_by = operator
    execution.started_by_operator = operator.operator_code
    execution.status = ExecutionStatus.IN_PROGRESS
    execution.save()
    order.status = Status.IN_PROGRESS
    order.save()
    lots = ", ".join(number for allocation in snapshots.values() for number in allocation)
    detail = f"Started on {station.code}." + (f" Reserved lots: {lots}." if lots else "")
    audit(order, Event.STEP_STARTED, step, detail, operator, resource_summary(pools, baseline), at=execution.started_at)
    return order


@transaction.atomic
def complete_step(order_code, consumptions, operator, qa_verified, *, at=None):
    if qa_verified is not True:
        raise ValidationError({"qa_verified": "Step verification is required."})
    order, step, execution = lock_order(order_code, Status.IN_PROGRESS)
    reserved = {code: Decimal(value) for code, value in execution.reserved_snapshot.items()}
    rows_by_code = defaultdict(list)
    for row in consumptions:
        rows_by_code[row["resource_code"]].append(row)
    if rows_by_code.keys() != reserved.keys() or any(row["actual_quantity"] < 0 for row in consumptions):
        raise ValidationError({"consumptions": "Submit nonnegative quantities for each reserved resource."})

    pools = list(lock_pools(reserved))
    lots_by_pool = lock_lots(pools)
    now = at or timezone.now()
    actual = {}
    deductions = []
    for pool in pools:
        lots = lots_by_pool[pool.pk]
        reserved_lots = {number: Decimal(amount) for number, amount in execution.reserved_lots[pool.code].items()}
        allocation = lot_deductions(pool, lots, rows_by_code[pool.code], reserved_lots)
        release_lot_reservations(lots, reserved_lots)
        for lot in lots:
            if amount := allocation.get(lot.lot_number):
                lot.consumed_total += amount
                lot.save(update_fields=["consumed_total"])
                MaterialConsumptionLog.objects.create(
                    order=order, step=step, step_execution=execution, resource=pool, quantity_consumed=amount,
                    lot_number_snapshot=lot.lot_number,
                    station_code=execution.station_code, operator=operator,
                    operator_code_snapshot=operator.operator_code, logged_at=now,
                )
                deductions.append(f"{amount:g} {pool.unit} from {lot.lot_number}")
        total = sum(allocation.values(), Decimal(0))
        if total and pool.category == ResourceCategory.RAW_BIOMATERIAL:
            order.active_material_lot = next(number for number, amount in allocation.items() if amount)
        pool.reserved_quantity -= reserved[pool.code]
        pool.consumed_total += total
        pool.save(update_fields=["reserved_quantity", "consumed_total"])
        actual[pool.code] = total
    execution.status = ExecutionStatus.COMPLETED
    execution.completed_at = now
    execution.completed_by = operator
    execution.completed_by_operator = operator.operator_code
    execution.qa_verified = True
    execution.save()
    detail = f"{step.name} verified on {execution.station_code}."
    if deductions:
        detail += " Deducted " + " · ".join(deductions) + "."
    audit(order, Event.STEP_COMPLETED, step, detail, operator,
          resource_summary(pools, actual) if deductions else "", at=now)
    if step.sequence_number < 5:
        order.current_step = WorkingStep.objects.get(sequence_number=step.sequence_number + 1)
        order.status = Status.QUEUED
        queue(order, order.current_step, at=now)
    else:
        _, year, number = order.order_code.split("-")
        order.udi_code = f"UDI-{year}-{int(number):04}"
        order.status = Status.DISPATCHED
        order.completed_at = now
        audit(order, Event.ORDER_DISPATCHED, step, f"Dispatched with {order.udi_code}.", operator, at=now)
    order.save()
    return order


@transaction.atomic
def hold_order(order_code, hold_reason, operator, *, at=None):
    order, step, execution = lock_order(order_code, Status.IN_PROGRESS)
    execution.status = ExecutionStatus.ON_HOLD
    execution.hold_reason = hold_reason
    execution.held_by = operator
    execution.held_by_operator = operator.operator_code
    execution.save()
    order.status = Status.ON_HOLD
    order.save()
    audit(order, Event.ORDER_HELD, step, hold_reason, operator, at=at)
    return order


@transaction.atomic
def resolve_hold(order_code, action, operator, target_step_sequence=None, rework_note=""):
    order, step, execution = lock_order(order_code, Status.ON_HOLD)
    if action == "RESUME":
        execution.status = ExecutionStatus.IN_PROGRESS
        execution.hold_reason = ""
        execution.held_by = None
        execution.held_by_operator = ""
        execution.save()
        order.status = Status.IN_PROGRESS
        audit(order, Event.HOLD_RESUMED, step, f"Resumed on {execution.station_code}.", operator)
    elif action == "REWORK":
        if target_step_sequence is None or not 1 <= target_step_sequence < step.sequence_number:
            raise ValidationError({"target_step_sequence": "Select an earlier step."})
        pools = list(lock_pools(execution.reserved_snapshot))
        lots_by_pool = lock_lots(pools)
        for pool in pools:
            reserved = {number: Decimal(amount) for number, amount in execution.reserved_lots[pool.code].items()}
            release_lot_reservations(lots_by_pool[pool.pk], reserved)
            pool.reserved_quantity -= Decimal(execution.reserved_snapshot[pool.code])
            pool.save(update_fields=["reserved_quantity"])
        execution.status = ExecutionStatus.REWORKED
        execution.rework_note = rework_note
        execution.completed_at = timezone.now()
        execution.save()
        order.current_step = WorkingStep.objects.get(sequence_number=target_step_sequence)
        order.status = Status.QUEUED
        attempt = queue(order, order.current_step)
        audit(order, Event.SENT_TO_REWORK, step,
              f"{order.current_step.name} · Attempt #{attempt.attempt_number} · {rework_note}", operator)
    else:
        raise ValidationError({"action": "Select RESUME or REWORK."})
    order.save()
    return order


@transaction.atomic
def replenish_stock(resource_code, quantity_added, lot_number, operator, receiving_note="", *, at=None):
    pool = get_object_or_404(Resource.objects.select_for_update(), code=resource_code)
    if not 0 < quantity_added <= Decimal("99999999.99") - pool.total_stock:
        raise ValidationError({"quantity_added": "Quantity must be positive and fit within the pool's capacity limit."})
    received = at or timezone.now()
    lot, created = MaterialLot.objects.select_for_update().get_or_create(
        resource=pool, lot_number=lot_number, defaults={"total_stock": quantity_added, "received_at": received},
    )
    if not created:
        lot.total_stock += quantity_added
        lot.save(update_fields=["total_stock"])
    pool.total_stock += quantity_added
    pool.active_lot_number = lot_number
    pool.save(update_fields=["total_stock", "active_lot_number"])
    ResourceReplenishmentLog.objects.create(
        resource=pool, quantity_added=quantity_added, lot_number=lot_number, operator=operator,
        operator_code_snapshot=operator.operator_code, receiving_note=receiving_note,
        logged_at=received,
    )
    return pool


@transaction.atomic
def adjust_stock(resource_code, lot_number, expected_unreserved, new_unreserved, reason, operator, note=""):
    pool = get_object_or_404(Resource.objects.select_for_update(), code=resource_code)
    lot = get_object_or_404(MaterialLot.objects.select_for_update(), resource=pool, lot_number=lot_number)
    previous = lot.unreserved_available
    if previous != expected_unreserved:
        raise Conflict("The unreserved balance changed. Review the latest count before adjusting.", code="stale_stock")
    if lot.total_stock == lot.consumed_total:
        raise ValidationError({"lot_number": "Choose an active lot."})
    delta = new_unreserved - previous
    if new_unreserved < 0 or pool.total_stock + delta > Decimal("99999999.99"):
        raise ValidationError({"new_unreserved": "The count must be nonnegative and fit within the pool's capacity limit."})
    if not delta:
        raise ValidationError({"new_unreserved": "Enter a count different from the current unreserved balance."})

    lot.total_stock += delta
    lot.save(update_fields=["total_stock"])
    pool.total_stock += delta
    pool.save(update_fields=["total_stock"])
    return StockAdjustment.objects.create(
        lot=lot, operator=operator, previous_unreserved=previous, new_unreserved=new_unreserved,
        reason=reason, note=note,
    )
