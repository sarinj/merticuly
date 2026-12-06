from datetime import datetime
from decimal import Decimal

from ..domain.inventory import Pool, adjust_lot_count, receive_stock
from .ports import Actor, AdjustmentResult, Clock, InventoryTransaction


class InventoryCommands:
    def __init__(self, transaction: InventoryTransaction, clock: Clock):
        self.transaction = transaction
        self.clock = clock

    def adjust_stock(
        self, resource_code: str, lot_number: str, expected_unreserved: Decimal,
        new_unreserved: Decimal, reason: str, operator: Actor, note: str = "",
    ) -> AdjustmentResult:
        with self.transaction() as session:
            pool = session.lock_pool(resource_code)
            lot = session.lock_lot(pool, lot_number)
            adjust_lot_count(pool, lot, expected_unreserved, new_unreserved)
            session.save_lot(pool, lot)
            session.save_pool(pool)
            adjustment_id = session.record_adjustment(
                pool, lot, expected_unreserved, new_unreserved, reason, operator, note, self.clock(),
            )
            return AdjustmentResult(adjustment_id, new_unreserved)

    def replenish_stock(
        self, resource_code: str, quantity_added: Decimal, lot_number: str,
        operator: Actor, receiving_note: str = "", *, at: datetime | None = None,
    ) -> Pool:
        with self.transaction() as session:
            pool = session.lock_pool(resource_code)
            receive_stock(pool, lot_number, quantity_added)
            received = at or self.clock()
            session.receive_lot(pool, lot_number, quantity_added, received)
            session.save_pool(pool)
            session.record_receipt(pool, lot_number, quantity_added, operator, receiving_note, received)
            return pool
