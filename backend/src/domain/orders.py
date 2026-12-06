from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import StrEnum

from .errors import Conflict, InvalidFields


class OrderStatus(StrEnum):
    QUEUED = "QUEUED"
    IN_PROGRESS = "IN_PROGRESS"
    ON_HOLD = "ON_HOLD"
    DISPATCHED = "DISPATCHED"

    @property
    def label(self) -> str:
        return _STATUS_LABELS[self]


_STATUS_LABELS = {
    OrderStatus.QUEUED: "Queued", OrderStatus.IN_PROGRESS: "In Progress",
    OrderStatus.ON_HOLD: "Quality Hold", OrderStatus.DISPATCHED: "Dispatched",
}
FINAL_STEP = 5


@dataclass(frozen=True, slots=True)
class Completion:
    status: OrderStatus
    next_step: int | None
    udi_code: str | None


def require_status(actual: OrderStatus, expected: OrderStatus) -> None:
    if actual != expected:
        raise Conflict(f"This action requires an order in {expected.label} status.", code="invalid_state")


def require_station(*, code: str, is_down: bool, occupied: set[str], capacity: int) -> None:
    if is_down:
        raise Conflict("The selected station is down.", code="station_unavailable")
    if code in occupied or len(occupied) >= capacity:
        raise Conflict("The selected station or step is at capacity.", code="station_unavailable")


def require_verification(verified: bool) -> None:
    if verified is not True:
        raise InvalidFields({"qa_verified": "Step verification is required."})


def completion_for(order_code: str, step: int, udi_kits_consumed: Decimal) -> Completion:
    if step < FINAL_STEP:
        return Completion(OrderStatus.QUEUED, step + 1, None)
    if udi_kits_consumed < 1:
        raise InvalidFields({"consumptions": "Dispatch requires at least one whole UDI kit."})
    _, year, number = order_code.split("-")
    return Completion(OrderStatus.DISPATCHED, None, f"UDI-{year}-{int(number):04}")


def require_rework_target(current: int, target: int | None) -> int:
    if target is None or not 1 <= target < current:
        raise InvalidFields({"target_step_sequence": "Select an earlier step."})
    return target


def is_overdue(status: str, due: date, today: date) -> bool:
    return status != OrderStatus.DISPATCHED and due < today


def step_is_bottleneck(
    *, has_queue: bool, has_deficit: bool, has_priority_queue: bool, capacity: int,
    occupied: set[str], station_codes: set[str], held: set[str], down: set[str],
) -> bool:
    if not has_queue:
        return False
    if has_deficit or (station_codes and station_codes <= (held | down)):
        return True
    full = len(occupied) >= capacity or (bool(station_codes) and station_codes <= occupied)
    return full and has_priority_queue
