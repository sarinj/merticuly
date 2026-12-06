from collections.abc import Iterable
from datetime import datetime, tzinfo
from decimal import Decimal

from ..domain.errors import Conflict, InvalidFields
from ..domain.inventory import (
    ZERO, Consumption, Pool, Reservation, consume_pool, group_consumption, release_reservation, reserve_pool,
)
from ..domain.orders import (
    OrderStatus, completion_for, require_rework_target, require_station, require_status, require_verification,
)
from .ports import ActiveStep, Actor, Clock, Intake, OrderRef, OrderSession, OrderTransaction


def material_summary(pools: Iterable[Pool], quantities: dict[str, Decimal]) -> str:
    return " · ".join(f"{quantities[pool.code]:g} {pool.unit} {pool.name}" for pool in pools)


def lock_expected_step(session: OrderSession, execution_id: int | None) -> ActiveStep:
    step = session.lock_active_step()
    if execution_id is not None and step.execution_id != execution_id:
        raise Conflict("This step attempt has changed. Review the current attempt and try again.", code="invalid_state")
    return step


def release_step_materials(session: OrderSession, reserved: Reservation) -> str | None:
    material_lot = None
    for pool, lots in session.lock_materials(reserved.quantities.keys()):
        release_reservation(pool, lots, reserved)
        for lot in lots:
            if lot.lot_number in reserved.lots.get(pool.code, {}):
                session.save_lot(pool, lot)
        session.save_pool(pool)
        if pool.is_raw_material:
            material_lot = session.last_consumed_raw_lot()
    return material_lot


class OrderCommands:
    def __init__(self, transaction: OrderTransaction, clock: Clock, business_timezone: tzinfo):
        self.transaction = transaction
        self.clock = clock
        self.business_timezone = business_timezone

    def create_order(
        self, intake: Intake, *, operator: Actor | None = None, order_code: str | None = None, at: datetime | None = None,
    ) -> OrderRef:
        with self.transaction() as session:
            now = self.clock()
            created_at = at or now
            order = session.create_order(intake, order_code, now.astimezone(self.business_timezone).year, created_at)
            step_name, _ = session.queue_step(1, created_at)
            session.audit("ORDER_CREATED", f"{intake.case_reference} queued for {step_name}.", operator, created_at)
            return order

    def start_step(
        self, order_code: str, station_code: str, operator: Actor, *, execution_id: int | None = None,
        at: datetime | None = None,
    ) -> OrderRef:
        with self.transaction() as session:
            order = session.lock_order(order_code)
            require_status(order.status, OrderStatus.QUEUED)
            lock_expected_step(session, execution_id)
            station = session.lock_station(station_code)
            require_station(code=station_code, is_down=station.is_down, occupied=station.occupied, capacity=station.capacity)
            baseline = session.recipe("START")
            materials = session.lock_materials(baseline.keys())
            allocations = {}
            material_lot = None
            for pool, lots in materials:
                allocation = reserve_pool(pool, lots, baseline[pool.code])
                for lot in lots:
                    if lot.lot_number in allocation:
                        session.save_lot(pool, lot)
                session.save_pool(pool)
                allocations[pool.code] = allocation
                if pool.is_raw_material:
                    material_lot = next(iter(allocation))
            started_at = at or self.clock()
            session.start_execution(station_code, Reservation(baseline, allocations), operator, started_at)
            result = session.save_order(OrderStatus.IN_PROGRESS, material_lot=material_lot)
            lot_numbers = ", ".join(number for allocation in allocations.values() for number in allocation)
            detail = f"Started on {station_code}." + (f" Reserved lots: {lot_numbers}." if lot_numbers else "")
            session.audit("STEP_STARTED", detail, operator, started_at,
                          material_summary((pool for pool, _ in materials), baseline))
            return result

    def return_to_queue(
        self, order_code: str, execution_id: int, reason: str, work_not_started: bool, operator: Actor,
    ) -> OrderRef:
        if type(execution_id) is not int or execution_id < 1:
            raise InvalidFields({"execution_id": "Select the current step attempt."})
        if work_not_started is not True:
            raise InvalidFields({"work_not_started": "Confirm that work on this step has not begun."})
        reason = reason.strip() if isinstance(reason, str) else ""
        if not 1 <= len(reason) <= 240:
            raise InvalidFields({"reason": "Enter a reason of up to 240 characters."})
        with self.transaction() as session:
            order = session.lock_order(order_code)
            require_status(order.status, OrderStatus.IN_PROGRESS)
            step = lock_expected_step(session, execution_id)
            material_lot = release_step_materials(session, step.reservation)
            now = self.clock()
            session.return_execution(now)
            session.queue_step(step.sequence_number, step.queued_at)
            detail = f"Attempt #{step.attempt_number} on {step.station_code} ended before work began. {reason}"
            session.audit("RETURNED_TO_QUEUE", detail, operator, now)
            return session.save_order(OrderStatus.QUEUED, material_lot=material_lot)

    def complete_step(
        self, order_code: str, consumptions: Iterable[Consumption], operator: Actor, qa_verified: bool,
        *, execution_id: int | None = None, at: datetime | None = None,
    ) -> OrderRef:
        require_verification(qa_verified)
        with self.transaction() as session:
            order = session.lock_order(order_code)
            require_status(order.status, OrderStatus.IN_PROGRESS)
            step = lock_expected_step(session, execution_id)
            reserved = step.reservation
            expected = {**session.recipe("COMPLETE"), **reserved.quantities}
            rows_by_code = group_consumption(consumptions, expected)
            materials = session.lock_materials(expected.keys())
            now = at or self.clock()
            actual = {}
            deductions = []
            material_lot = None
            for pool, lots in materials:
                allocation = consume_pool(pool, lots, rows_by_code[pool.code], reserved)
                for lot in lots:
                    amount = allocation.get(lot.lot_number, ZERO)
                    if amount or lot.lot_number in reserved.lots.get(pool.code, {}):
                        session.save_lot(pool, lot)
                    if amount:
                        session.record_consumption(pool, lot, amount, operator, now)
                        deductions.append(f"{amount:g} {pool.unit} from {lot.lot_number}")
                session.save_pool(pool)
                total = sum(allocation.values(), ZERO)
                if total and pool.is_raw_material:
                    material_lot = next(number for number, amount in allocation.items() if amount)
                actual[pool.code] = total

            outcome = completion_for(order_code, step.sequence_number, actual.get("UDI_KIT", ZERO))
            session.complete_execution(operator, now)
            detail = f"{step.name} verified on {step.station_code}."
            if deductions:
                detail += " Deducted " + " · ".join(deductions) + "."
            session.audit("STEP_COMPLETED", detail, operator, now,
                          material_summary((pool for pool, _ in materials), actual) if deductions else "")
            if outcome.next_step is not None:
                session.queue_step(outcome.next_step, now)
            else:
                session.audit("ORDER_DISPATCHED", f"Dispatched with {outcome.udi_code}.", operator, now)
            return session.save_order(outcome.status, material_lot=material_lot, udi_code=outcome.udi_code, at=now)

    def hold_order(
        self, order_code: str, hold_reason: str, operator: Actor, *, execution_id: int | None = None,
        at: datetime | None = None,
    ) -> OrderRef:
        with self.transaction() as session:
            order = session.lock_order(order_code)
            require_status(order.status, OrderStatus.IN_PROGRESS)
            lock_expected_step(session, execution_id)
            session.hold_execution(hold_reason, operator)
            result = session.save_order(OrderStatus.ON_HOLD)
            session.audit("ORDER_HELD", hold_reason, operator, at or self.clock())
            return result

    def resolve_hold(
        self, order_code: str, action: str, operator: Actor,
        target_step_sequence: int | None = None, rework_note: str = "",
        *, execution_id: int | None = None,
    ) -> OrderRef:
        with self.transaction() as session:
            order = session.lock_order(order_code)
            require_status(order.status, OrderStatus.ON_HOLD)
            step = lock_expected_step(session, execution_id)
            if action == "RESUME":
                session.resume_execution()
                session.audit("HOLD_RESUMED", f"Resumed on {step.station_code}.", operator, self.clock())
                return session.save_order(OrderStatus.IN_PROGRESS)
            if action != "REWORK":
                raise InvalidFields({"action": "Select RESUME or REWORK."})

            target = require_rework_target(step.sequence_number, target_step_sequence)
            material_lot = release_step_materials(session, step.reservation)
            session.rework_execution(rework_note, self.clock())
            step_name, attempt_number = session.queue_step(target, self.clock())
            session.audit("SENT_TO_REWORK", f"{step_name} · Attempt #{attempt_number} · {rework_note}", operator, self.clock())
            return session.save_order(OrderStatus.QUEUED, material_lot=material_lot)
