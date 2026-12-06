from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from django.db import migrations
from django.utils import timezone


OPENING_LOTS = {
    "TI_POWDER": "LOT-TI-26119A",
    "PEEK_FILAMENT": "LOT-PK-26044B",
    "STERILE_PACK": "LOT-SP-2603",
    "UDI_KIT": "LOT-UDI-2609",
}


def backfill(apps, schema_editor):
    db = schema_editor.connection.alias
    resources = apps.get_model("manufacturing", "Resource").objects.using(db)
    lots = apps.get_model("manufacturing", "MaterialLot").objects.using(db)
    executions = apps.get_model("manufacturing", "OrderStepExecution").objects.using(db)

    for pool in resources.all():
        received, consumed, reserved = (defaultdict(Decimal) for _ in range(3))
        received_at = {}
        for receipt in pool.replenishment_logs.order_by("logged_at", "pk"):
            received[receipt.lot_number] += receipt.quantity_added
            received_at.setdefault(receipt.lot_number, receipt.logged_at)
        for log in pool.consumption_logs.all():
            consumed[log.lot_number_snapshot] += log.quantity_consumed
        for execution in executions.filter(reserved_snapshot__has_key=pool.code):
            number = execution.reserved_lots.get(pool.code) or pool.active_lot_number
            amount = execution.reserved_snapshot[pool.code]
            execution.reserved_lots[pool.code] = {number: amount}
            execution.save(update_fields=["reserved_lots"])
            if execution.status in ("IN_PROGRESS", "ON_HOLD"):
                reserved[number] += Decimal(amount)

        opening_quantity = pool.total_stock - sum(received.values())
        uncredited = (set(consumed) | set(reserved) | {pool.active_lot_number}) - set(received) - {""}
        opening = next(iter(uncredited)) if len(uncredited) == 1 else OPENING_LOTS[pool.code]
        if opening_quantity:
            received[opening] += opening_quantity
            received_at[opening] = min(received_at.values(), default=timezone.now()) - timedelta(seconds=1)

        numbers = set(received) | set(consumed) | set(reserved)
        if (sum(consumed.values()) != pool.consumed_total or sum(reserved.values()) != pool.reserved_quantity
                or any(not number or received[number] < consumed[number] + reserved[number] for number in numbers)):
            raise ValueError(f"{pool.code} legacy receipts and deductions do not reconcile by lot. "
                             "Reconcile the legacy inventory records before migrating.")
        lots.bulk_create([
            lots.model(resource_id=pool.pk, lot_number=number, total_stock=received[number],
                       consumed_total=consumed[number], reserved_quantity=reserved[number],
                       received_at=received_at.get(number, timezone.now()))
            for number in sorted(numbers)
        ])


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0005_material_lots")]
    operations = [migrations.RunPython(backfill)]
