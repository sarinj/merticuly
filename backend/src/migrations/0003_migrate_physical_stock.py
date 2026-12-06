from decimal import Decimal

from django.db import migrations


OLD_HOURS = {"machine-hours", "specialist-labor"}
MATERIALS = {
    "ti-6al-4v": ("TI_POWDER", "RAW_BIOMATERIAL", 50),
    "peek-filament": ("PEEK_FILAMENT", "RAW_BIOMATERIAL", 80),
    "udi-kit": ("UDI_KIT", "PACKAGING_KIT", 10),
}
BIOMATERIALS = {
    "CRANIAL_TI": ("TI_POWDER", 48),
    "MANDIBULAR_TI": ("TI_POWDER", 42),
    "ORBITAL_TI": ("TI_POWDER", 18),
    "CRANIAL_PEEK": ("PEEK_FILAMENT", 38),
}


def migrate_physical_stock(apps, schema_editor):
    db = schema_editor.connection.alias
    resources = apps.get_model("manufacturing", "Resource").objects.using(db)
    if not resources.exists():
        return
    requirements = apps.get_model("manufacturing", "StepMaterialRequirement").objects.using(db)
    consumption = apps.get_model("manufacturing", "MaterialConsumptionLog").objects.using(db)
    replenishments = apps.get_model("manufacturing", "ResourceReplenishmentLog").objects.using(db)
    executions = apps.get_model("manufacturing", "OrderStepExecution").objects.using(db)
    events = apps.get_model("manufacturing", "OrderAuditEvent").objects.using(db)
    steps = apps.get_model("manufacturing", "WorkingStep").objects.using(db)

    legacy = resources.filter(code__in=OLD_HOURS)
    consumption.filter(resource__in=legacy).delete()
    replenishments.filter(resource__in=legacy).delete()
    requirements.filter(resource__in=legacy).delete()
    legacy.delete()
    for old, (code, category, threshold) in MATERIALS.items():
        resources.filter(code=old).update(code=code, category=category, low_stock_threshold=threshold)

    sterilize = steps.get(sequence_number=3)
    reserve = executions.filter(step=sterilize, status__in=["IN_PROGRESS", "ON_HOLD"]).count()
    pack = resources.create(
        code="STERILE_PACK", name="Autoclave Sterile Pack", category="STERILE_CONSUMABLE",
        unit="units", total_stock=50, low_stock_threshold=10, active_lot_number="LOT-SP-2603",
        reserved_quantity=Decimal(reserve),
    )
    # Earlier sterilization activity has no documented pack deductions. Reserve only work still occupying a station.
    for execution in executions.all().iterator():
        snapshot = {MATERIALS[code][0]: value for code, value in execution.reserved_snapshot.items() if code in MATERIALS}
        lots = {MATERIALS[code][0]: lot for code, lot in execution.reserved_lots.items() if code in MATERIALS}
        if execution.step_id == sterilize.pk and execution.status in ("IN_PROGRESS", "ON_HOLD"):
            snapshot[pack.code] = "1"
            lots[pack.code] = pack.active_lot_number
        executions.filter(pk=execution.pk).update(reserved_snapshot=snapshot, reserved_lots=lots)

    names = {row[0] for row in resources.values_list("name")}
    for event in events.exclude(resource_summary_badge="").iterator():
        parts = event.resource_summary_badge.split(" · ")
        physical = " · ".join(part for part in parts if any(part.endswith(name) for name in names))
        if physical != event.resource_summary_badge:
            events.filter(pk=event.pk).update(resource_summary_badge=physical)

    for implant, (code, amount) in BIOMATERIALS.items():
        for sequence, material, quantity in [(2, code, amount), (3, pack.code, 1), (5, "UDI_KIT", 1)]:
            requirements.update_or_create(
                implant_category=implant, resource=resources.get(code=material), step=steps.get(sequence_number=sequence),
                defaults={"baseline_quantity": Decimal(quantity)},
            )


class Migration(migrations.Migration):
    dependencies = [("manufacturing", "0002_material_models")]
    operations = [migrations.RunPython(migrate_physical_stock)]
