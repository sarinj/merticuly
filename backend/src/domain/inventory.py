from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal

from .errors import Conflict, InvalidFields


ZERO = Decimal(0)
MAX_STOCK = Decimal("99999999.99")
MOVEMENT_KINDS = ("CONSUMPTION", "REPLENISHMENT", "ADJUSTMENT")


def allocatable_quantity(unit: str, balance: Decimal) -> Decimal:
    return balance // 1 if unit == "units" else balance


def available_stock(total_stock: Decimal, consumed_total: Decimal) -> Decimal:
    return total_stock - consumed_total


def unreserved_stock(total_stock: Decimal, consumed_total: Decimal, reserved_quantity: Decimal) -> Decimal:
    return available_stock(total_stock, consumed_total) - reserved_quantity


@dataclass(slots=True)
class Balance:
    total_stock: Decimal
    consumed_total: Decimal
    reserved_quantity: Decimal

    @property
    def available_stock(self) -> Decimal:
        return available_stock(self.total_stock, self.consumed_total)

    @property
    def unreserved_available(self) -> Decimal:
        return unreserved_stock(self.total_stock, self.consumed_total, self.reserved_quantity)


@dataclass(slots=True)
class Lot(Balance):
    lot_number: str


@dataclass(slots=True)
class Pool(Balance):
    code: str
    name: str
    unit: str
    category: str
    low_stock_threshold: Decimal
    active_lot_number: str

    @property
    def is_raw_material(self) -> bool:
        return self.category == "RAW_BIOMATERIAL"

    def require_valid_unit(self, amount: Decimal, field: str) -> None:
        if amount != allocatable_quantity(self.unit, amount):
            raise InvalidFields({field: f"Enter a whole number of units for {self.name}."})


@dataclass(frozen=True, slots=True)
class Consumption:
    resource_code: str
    actual_quantity: Decimal
    lot_number: str | None = None


@dataclass(frozen=True, slots=True)
class Reservation:
    quantities: Mapping[str, Decimal]
    lots: Mapping[str, Mapping[str, Decimal]]


def adjust_lot_count(pool: Pool, lot: Lot, expected: Decimal, counted: Decimal) -> None:
    if lot.unreserved_available != expected:
        raise Conflict("The unreserved balance changed. Review the latest count before adjusting.", code="stale_stock")
    if lot.total_stock == lot.consumed_total:
        raise InvalidFields({"lot_number": "Choose an active lot."})
    pool.require_valid_unit(counted, "new_unreserved")
    delta = counted - expected
    if counted < 0 or pool.total_stock + delta > MAX_STOCK:
        raise InvalidFields({"new_unreserved": "The count must be nonnegative and fit within the pool's capacity limit."})
    if not delta:
        raise InvalidFields({"new_unreserved": "Enter a count different from the current unreserved balance."})
    lot.total_stock += delta
    pool.total_stock += delta


def receive_stock(pool: Pool, lot_number: str, quantity: Decimal) -> None:
    pool.require_valid_unit(quantity, "quantity_added")
    if not 0 < quantity <= MAX_STOCK - pool.total_stock:
        raise InvalidFields({"quantity_added": "Quantity must be positive and fit within the pool's capacity limit."})
    pool.total_stock += quantity
    pool.active_lot_number = lot_number


def allocate_fifo(
    pool: Pool, lots: Sequence[Lot], quantity: Decimal, reserved: Mapping[str, Decimal] | None = None,
) -> tuple[dict[str, Decimal], Decimal]:
    allocation: dict[str, Decimal] = {}
    remaining = quantity
    # Legacy consumption takes this execution's reservations before unreserved stock.
    booked = reserved or {}
    if booked:
        for lot in lots:
            usable = booked.get(lot.lot_number, ZERO)
            amount = min(remaining, allocatable_quantity(pool.unit, usable))
            if amount:
                allocation[lot.lot_number] = amount
                remaining -= amount
    for lot in lots:
        if not remaining:
            break
        number = lot.lot_number
        usable = lot.unreserved_available + booked.get(number, ZERO) - allocation.get(number, ZERO)
        amount = min(remaining, allocatable_quantity(pool.unit, usable))
        if amount:
            allocation[lot.lot_number] = allocation.get(lot.lot_number, ZERO) + amount
            remaining -= amount
    return allocation, remaining


def reserve_pool(pool: Pool, lots: Sequence[Lot], quantity: Decimal) -> dict[str, Decimal]:
    pool.require_valid_unit(quantity, "baseline_quantity")
    allocation, deficit = allocate_fifo(pool, lots, quantity)
    if deficit:
        raise Conflict(f"{pool.name} is short by {deficit:g} {pool.unit}.", code="stock_deficit")
    for lot in lots:
        lot.reserved_quantity += allocation.get(lot.lot_number, ZERO)
    pool.reserved_quantity += quantity
    return allocation


def group_consumption(
    rows: Iterable[Consumption], reserved: Mapping[str, Decimal],
) -> dict[str, list[Consumption]]:
    grouped = defaultdict(list)
    for row in rows:
        if row.actual_quantity < 0:
            raise InvalidFields({"consumptions": "Submit nonnegative quantities for each recipe material."})
        grouped[row.resource_code].append(row)
    if grouped.keys() != reserved.keys():
        raise InvalidFields({"consumptions": "Submit nonnegative quantities for each recipe material."})
    return dict(grouped)


def group_rework_consumption(
    rows: Iterable[Consumption], recipe: Mapping[str, Decimal],
) -> dict[str, list[Consumption]]:
    grouped = defaultdict(list)
    for row in rows:
        if row.resource_code not in recipe:
            raise InvalidFields({"consumptions": "Choose a material from the held step's recipe."})
        if not row.lot_number or row.actual_quantity <= 0:
            raise InvalidFields({"consumptions": "Choose a lot and enter a positive quantity for each used material."})
        grouped[row.resource_code].append(row)
    return dict(grouped)


def lot_deductions(
    pool: Pool, lots: Sequence[Lot], rows: Sequence[Consumption], reserved: Mapping[str, Decimal],
) -> dict[str, Decimal]:
    for row in rows:
        pool.require_valid_unit(row.actual_quantity, "consumptions")
    if len(rows) == 1 and rows[0].lot_number is None:
        allocation, shortage = allocate_fifo(pool, lots, rows[0].actual_quantity, reserved)
        if shortage:
            raise Conflict(f"Insufficient unreserved stock for {pool.name} overage.", code="stock_deficit")
        return allocation
    allocation: dict[str, Decimal] = {}
    eligible = {lot.lot_number: lot for lot in lots}
    for row in rows:
        number = row.lot_number
        if number is None or number not in eligible or number in allocation:
            raise InvalidFields({"consumptions": "Select a distinct lot belonging to the material for each quantity."})
        usable = allocatable_quantity(pool.unit, eligible[number].unreserved_available + reserved.get(number, ZERO))
        if row.actual_quantity > usable:
            raise Conflict(f"Lot {number} has only {usable:g} {pool.unit} available to this step.", code="stock_deficit")
        allocation[number] = row.actual_quantity
    return allocation


def release_reservation(pool: Pool, lots: Sequence[Lot], reservation: Reservation) -> None:
    reserved = reservation.lots.get(pool.code, {})
    for lot in lots:
        lot.reserved_quantity -= reserved.get(lot.lot_number, ZERO)
    pool.reserved_quantity -= reservation.quantities.get(pool.code, ZERO)


def consume_pool(
    pool: Pool, lots: Sequence[Lot], rows: Sequence[Consumption], reservation: Reservation,
) -> dict[str, Decimal]:
    allocation = lot_deductions(pool, lots, rows, reservation.lots.get(pool.code, {}))
    release_reservation(pool, lots, reservation)
    for lot in lots:
        lot.consumed_total += allocation.get(lot.lot_number, ZERO)
    pool.consumed_total += sum(allocation.values(), ZERO)
    return allocation
