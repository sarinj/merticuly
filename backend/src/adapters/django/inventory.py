from contextlib import contextmanager
from datetime import datetime
from decimal import Decimal

from django.db import transaction

from ...application.ports import Actor
from ...domain.inventory import Lot, Pool
from ...models import MaterialLot, Resource, ResourceReplenishmentLog, StockAdjustment
from .records import get_row


class LockedBalances:
    def __init__(self):
        self.pools = {}
        self.lots = {}

    def map_pool(self, row: Resource) -> Pool:
        self.pools[row.code] = row
        return Pool(
            code=row.code, name=row.name, unit=row.unit, category=row.category,
            total_stock=row.total_stock, consumed_total=row.consumed_total, reserved_quantity=row.reserved_quantity,
            low_stock_threshold=row.low_stock_threshold, active_lot_number=row.active_lot_number,
        )

    def map_lot(self, resource_code: str, row: MaterialLot) -> Lot:
        self.lots[resource_code, row.lot_number] = row
        return Lot(
            lot_number=row.lot_number, total_stock=row.total_stock,
            consumed_total=row.consumed_total, reserved_quantity=row.reserved_quantity,
        )

    def save_pool(self, pool: Pool) -> None:
        row = self.pools[pool.code]
        row.total_stock = pool.total_stock
        row.consumed_total = pool.consumed_total
        row.reserved_quantity = pool.reserved_quantity
        row.active_lot_number = pool.active_lot_number
        row.save(update_fields=["total_stock", "consumed_total", "reserved_quantity", "active_lot_number"])

    def save_lot(self, pool: Pool, lot: Lot) -> None:
        row = self.lots[pool.code, lot.lot_number]
        row.total_stock = lot.total_stock
        row.consumed_total = lot.consumed_total
        row.reserved_quantity = lot.reserved_quantity
        row.save(update_fields=["total_stock", "consumed_total", "reserved_quantity"])


class DjangoInventorySession(LockedBalances):
    def lock_pool(self, resource_code: str) -> Pool:
        return self.map_pool(get_row(Resource.objects.select_for_update(), code=resource_code))

    def lock_lot(self, pool: Pool, lot_number: str) -> Lot:
        row = get_row(MaterialLot.objects.select_for_update(), resource=self.pools[pool.code], lot_number=lot_number)
        return self.map_lot(pool.code, row)

    def receive_lot(self, pool: Pool, lot_number: str, quantity: Decimal, at: datetime) -> None:
        lot, created = MaterialLot.objects.select_for_update().get_or_create(
            resource=self.pools[pool.code], lot_number=lot_number,
            defaults={"total_stock": quantity, "received_at": at},
        )
        if not created:
            lot.total_stock += quantity
            lot.save(update_fields=["total_stock"])

    def record_receipt(
        self, pool: Pool, lot_number: str, quantity: Decimal, actor: Actor, note: str, at: datetime,
    ) -> None:
        ResourceReplenishmentLog.objects.create(
            resource=self.pools[pool.code], quantity_added=quantity, lot_number=lot_number, operator_id=actor.id,
            operator_code_snapshot=actor.code, receiving_note=note, logged_at=at,
        )

    def record_adjustment(
        self, pool: Pool, lot: Lot, previous: Decimal, counted: Decimal,
        reason: str, actor: Actor, note: str, at: datetime,
    ) -> int:
        return StockAdjustment.objects.create(
            lot=self.lots[pool.code, lot.lot_number], operator_id=actor.id,
            previous_unreserved=previous, new_unreserved=counted, reason=reason, note=note, logged_at=at,
        ).pk


@contextmanager
def inventory_transaction():
    with transaction.atomic():
        yield DjangoInventorySession()
