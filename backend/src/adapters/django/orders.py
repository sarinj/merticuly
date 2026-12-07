from collections import defaultdict
from collections.abc import Collection
from contextlib import contextmanager
from datetime import datetime
from decimal import Decimal

from django.db import transaction
from django.db.models import Max
from django.db.models.functions import Length

from ...application.ports import ActiveStep, Actor, Intake, OrderRef, StationCapacity
from ...domain.errors import InvalidFields
from ...domain.inventory import Lot, Pool, Reservation
from ...domain.orders import OrderStatus
from ...models import (
    Event, ExecutionStatus, ImplantPiece, ManufacturingOrder, MaterialConsumptionLog, MaterialLot, OCCUPIED,
    OrderAuditEvent, OrderStepExecution, Resource, ResourceCategory, Station, WorkingStep,
)
from .inventory import LockedBalances
from .recipes import current_requirements, recipe_rows, step_quantities
from .records import get_row, latest_hold_ids


class DjangoOrderSession(LockedBalances):
    def create_order(self, intake: Intake, order_code: str | None, year: int, at: datetime) -> OrderRef:
        self.step = WorkingStep.objects.select_for_update(no_key=True).get(sequence_number=1)
        if order_code is None:
            prefix = f"ORD-{year}-"
            last = (ManufacturingOrder.objects.filter(order_code__startswith=prefix)
                    .order_by(Length("order_code").desc(), "-order_code").values_list("order_code", flat=True).first())
            number = int(last.rsplit("-", 1)[1]) + 1 if last else 1
            order_code = f"{prefix}{number:03}"
        piece = ImplantPiece.objects.select_for_update().filter(code=intake.implant_category, is_active=True).first()
        if piece is None:
            raise InvalidFields({"implant_category": "Select an active implant piece."})
        snapshot = recipe_rows(current_requirements().filter(implant=piece))
        if not any(row["step_sequence"] == 5 and row["resource_code"] == "UDI_KIT" for row in snapshot):
            raise InvalidFields({"implant_category": "Add the UDI kit to the final step before creating an order."})
        self.order = ManufacturingOrder.objects.create(
            order_code=order_code, current_step=self.step, created_at=at,
            case_reference=intake.case_reference, hospital_code=intake.hospital_code,
            implant_category=piece.code, implant_name=piece.name, recipe_revision=piece.revision,
            recipe_snapshot=snapshot, target_delivery_date=intake.target_delivery_date,
            priority=intake.priority,
        )
        return OrderRef(self.order.order_code, OrderStatus(self.order.status))

    def lock_order(self, order_code: str) -> OrderRef:
        self.order = get_row(ManufacturingOrder.objects.select_for_update(), order_code=order_code)
        return OrderRef(order_code, OrderStatus(self.order.status))

    def lock_active_step(self) -> ActiveStep:
        # The step lock protects capacity across different stations and permits foreign key inserts.
        self.step = WorkingStep.objects.select_for_update(no_key=True).get(pk=self.order.current_step_id)
        self.execution = self.order.step_executions.select_for_update().get(step=self.step, status=self.order.status)
        reservation = Reservation(
            {code: Decimal(quantity) for code, quantity in self.execution.reserved_snapshot.items()},
            {code: {number: Decimal(quantity) for number, quantity in lots.items()}
             for code, lots in self.execution.reserved_lots.items()},
        )
        return ActiveStep(
            execution_id=self.execution.pk, attempt_number=self.execution.attempt_number, queued_at=self.execution.queued_at,
            sequence_number=self.step.sequence_number, name=self.step.name, station_code=self.execution.station_code,
            reservation=reservation,
        )

    def lock_station(self, station_code: str) -> StationCapacity:
        station = Station.objects.select_for_update().filter(step=self.step, code=station_code).first()
        if station is None:
            raise InvalidFields({"station_code": "Select a station belonging to the current step."})
        occupied = set(self.step.executions.filter(status__in=OCCUPIED).values_list("station_code", flat=True))
        return StationCapacity(station.is_down, occupied, self.step.max_concurrent_capacity)

    def recipe(self, timing: str | None = None) -> dict[str, Decimal]:
        return step_quantities(self.order, self.step, timing)

    def lock_materials(self, codes: Collection[str]) -> list[tuple[Pool, list[Lot]]]:
        pools = list(Resource.objects.select_for_update().filter(code__in=codes).order_by("pk"))
        by_resource = {pool.pk: pool.code for pool in pools}
        lots = defaultdict(list)
        for row in MaterialLot.objects.select_for_update().filter(resource__in=pools).order_by("resource_id", "received_at", "pk"):
            lots[row.resource_id].append(self.map_lot(by_resource[row.resource_id], row))
        return [(self.map_pool(pool), lots[pool.pk]) for pool in pools]

    def start_execution(self, station_code: str, reservation: Reservation, actor: Actor, at: datetime) -> None:
        execution = self.execution
        execution.reserved_snapshot = {code: str(quantity) for code, quantity in reservation.quantities.items()}
        execution.reserved_lots = {
            code: {number: str(quantity) for number, quantity in lots.items()} for code, lots in reservation.lots.items()
        }
        execution.station_code = station_code
        execution.started_at = at
        execution.started_by_id = actor.id
        execution.started_by_operator = actor.code
        execution.status = ExecutionStatus.IN_PROGRESS
        execution.save()

    def complete_execution(self, actor: Actor, at: datetime) -> None:
        execution = self.execution
        execution.status = ExecutionStatus.COMPLETED
        execution.completed_at = at
        execution.completed_by_id = actor.id
        execution.completed_by_operator = actor.code
        execution.qa_verified = True
        execution.save()

    def return_execution(self, at: datetime) -> None:
        self.execution.status = ExecutionStatus.RETURNED
        self.execution.completed_at = at
        self.execution.save(update_fields=["status", "completed_at"])

    def last_consumed_raw_lot(self) -> str:
        return (self.order.consumption_logs.filter(
            resource__category=ResourceCategory.RAW_BIOMATERIAL, quantity_consumed__gt=0,
            step_execution__status=ExecutionStatus.COMPLETED,
        ).order_by("-logged_at", "-step_execution_id", "pk").values_list("lot_number_snapshot", flat=True).first() or "")

    def hold_execution(self, reason: str, actor: Actor) -> None:
        execution = self.execution
        execution.status = ExecutionStatus.ON_HOLD
        execution.hold_reason = reason
        execution.held_by_id = actor.id
        execution.held_by_operator = actor.code
        execution.save()

    def current_hold_id(self) -> int | None:
        return latest_hold_ids(self.order.pk, self.step.pk).first()

    def resume_execution(self) -> None:
        execution = self.execution
        execution.status = ExecutionStatus.IN_PROGRESS
        execution.hold_reason = ""
        execution.held_by_id = None
        execution.held_by_operator = ""
        execution.save()

    def rework_execution(self, note: str, at: datetime) -> None:
        execution = self.execution
        execution.status = ExecutionStatus.REWORKED
        execution.rework_note = note
        execution.completed_at = at
        execution.save()

    def queue_step(self, sequence_number: int, at: datetime) -> tuple[str, int]:
        # Only the current step is locked. Locking a destination would invert lock order during rework.
        step = self.step if self.step.sequence_number == sequence_number else WorkingStep.objects.get(sequence_number=sequence_number)
        last = self.order.step_executions.filter(step=step).aggregate(last=Max("attempt_number"))["last"]
        attempt = (last or 0) + 1
        OrderStepExecution.objects.create(order=self.order, step=step, attempt_number=attempt, queued_at=at)
        self.order.current_step = step
        return step.name, attempt

    def save_order(
        self, status: OrderStatus, *, material_lot: str | None = None, udi_code: str | None = None, at: datetime | None = None,
    ) -> OrderRef:
        if material_lot is not None:
            self.order.active_material_lot = material_lot
        if udi_code is not None:
            self.order.udi_code = udi_code
            self.order.completed_at = at
        self.order.status = status
        self.order.save()
        return OrderRef(self.order.order_code, status)

    def record_consumption(self, pool: Pool, lot: Lot, quantity: Decimal, actor: Actor, at: datetime) -> None:
        MaterialConsumptionLog.objects.create(
            order=self.order, step=self.step, step_execution=self.execution, resource=self.pools[pool.code],
            quantity_consumed=quantity, lot_number_snapshot=lot.lot_number, station_code=self.execution.station_code,
            operator_id=actor.id, operator_code_snapshot=actor.code, logged_at=at,
        )

    def audit(self, event: str, detail: str, actor: Actor | None, at: datetime, summary: str = "") -> None:
        OrderAuditEvent.objects.create(
            order=self.order, event_type=event, step=self.step, title=Event(event).label,
            detail=detail, operator_id=actor.id if actor else None, operator_code_snapshot=actor.code if actor else "",
            resource_summary_badge=summary, created_at=at,
        )


@contextmanager
def order_transaction():
    with transaction.atomic():
        yield DjangoOrderSession()
