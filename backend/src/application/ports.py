from collections.abc import Callable, Collection, Sequence
from contextlib import AbstractContextManager
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Protocol

from ..domain.inventory import Lot, Pool, Reservation
from ..domain.orders import OrderStatus


@dataclass(frozen=True, slots=True)
class Actor:
    id: int
    code: str


@dataclass(frozen=True, slots=True)
class OrderRef:
    order_code: str
    status: OrderStatus


@dataclass(frozen=True, slots=True)
class Intake:
    case_reference: str
    hospital_code: str
    implant_category: str
    target_delivery_date: date
    priority: str


@dataclass(frozen=True, slots=True)
class ActiveStep:
    execution_id: int
    attempt_number: int
    queued_at: datetime
    sequence_number: int
    name: str
    station_code: str
    reservation: Reservation


@dataclass(frozen=True, slots=True)
class StationCapacity:
    is_down: bool
    occupied: set[str]
    capacity: int


@dataclass(frozen=True, slots=True)
class AdjustmentResult:
    id: int
    unreserved_available: Decimal


class InventorySession(Protocol):
    def lock_pool(self, resource_code: str) -> Pool: ...
    def lock_lot(self, pool: Pool, lot_number: str) -> Lot: ...
    def save_pool(self, pool: Pool) -> None: ...
    def save_lot(self, pool: Pool, lot: Lot) -> None: ...
    def receive_lot(self, pool: Pool, lot_number: str, quantity: Decimal, at: datetime) -> None: ...
    def record_receipt(self, pool: Pool, lot_number: str, quantity: Decimal, actor: Actor, note: str, at: datetime) -> None: ...
    def record_adjustment(
        self, pool: Pool, lot: Lot, previous: Decimal, counted: Decimal, reason: str, actor: Actor, note: str, at: datetime,
    ) -> int: ...


class OrderSession(Protocol):
    # An order session acquires a single order and its current execution before inventory.
    def create_order(self, intake: Intake, order_code: str | None, year: int, at: datetime) -> OrderRef: ...
    def lock_order(self, order_code: str) -> OrderRef: ...
    def lock_active_step(self) -> ActiveStep: ...
    def lock_station(self, station_code: str) -> StationCapacity: ...
    def recipe(self, timing: str | None = None) -> dict[str, Decimal]: ...
    def lock_materials(self, codes: Collection[str]) -> Sequence[tuple[Pool, Sequence[Lot]]]: ...
    def save_pool(self, pool: Pool) -> None: ...
    def save_lot(self, pool: Pool, lot: Lot) -> None: ...
    def start_execution(self, station_code: str, reservation: Reservation, actor: Actor, at: datetime) -> None: ...
    def complete_execution(self, actor: Actor, at: datetime) -> None: ...
    def return_execution(self, at: datetime) -> None: ...
    def last_consumed_raw_lot(self) -> str: ...
    def hold_execution(self, reason: str, actor: Actor) -> None: ...
    def current_hold_id(self) -> int | None: ...
    def resume_execution(self) -> None: ...
    def rework_execution(self, note: str, at: datetime) -> None: ...
    def queue_step(self, sequence_number: int, at: datetime) -> tuple[str, int]: ...
    def save_order(
        self, status: OrderStatus, *, material_lot: str | None = None, udi_code: str | None = None, at: datetime | None = None,
    ) -> OrderRef: ...
    def record_consumption(self, pool: Pool, lot: Lot, quantity: Decimal, actor: Actor, at: datetime) -> None: ...
    def audit(self, event: str, detail: str, actor: Actor | None, at: datetime, summary: str = "") -> None: ...


InventoryTransaction = Callable[[], AbstractContextManager[InventorySession]]
OrderTransaction = Callable[[], AbstractContextManager[OrderSession]]
Clock = Callable[[], datetime]
