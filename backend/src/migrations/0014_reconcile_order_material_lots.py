from django.db import migrations
from django.db.models import Exists, OuterRef, Subquery


def reconcile_material_lots(apps, schema_editor):
    db = schema_editor.connection.alias
    orders = apps.get_model("manufacturing", "ManufacturingOrder").objects.using(db)
    executions = apps.get_model("manufacturing", "OrderStepExecution").objects.using(db)
    resources = apps.get_model("manufacturing", "Resource").objects.using(db)
    logs = apps.get_model("manufacturing", "MaterialConsumptionLog").objects.using(db)

    raw_codes = set(resources.filter(category="RAW_BIOMATERIAL").values_list("code", flat=True))
    consumed = logs.filter(order_id=OuterRef("pk"), resource__code__in=raw_codes,
                           step_execution__status="COMPLETED", quantity_consumed__gt=0)
    current = executions.filter(order_id=OuterRef("pk"), status__in=["IN_PROGRESS", "ON_HOLD"])
    candidates = orders.exclude(active_material_lot="").exclude(
        Exists(consumed.filter(lot_number_snapshot=OuterRef("active_material_lot"))),
    ).annotate(
        reservations=Subquery(current.values("reserved_lots")[:1]),
        last_consumed=Subquery(consumed.order_by("-logged_at", "-step_execution_id", "pk").values("lot_number_snapshot")[:1]),
    )
    for order in candidates.iterator():
        if any(order.active_material_lot in lots for code, lots in (order.reservations or {}).items() if code in raw_codes):
            continue
        orders.filter(pk=order.pk).update(active_material_lot=order.last_consumed or "")


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0013_free_text_order_references")]
    operations = [migrations.RunPython(reconcile_material_lots, migrations.RunPython.noop)]
