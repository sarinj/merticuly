from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from ..domain.inventory import available_stock, unreserved_stock
from .operators import User
from .orders import ImplantPiece, ManufacturingOrder, OrderStepExecution
from .production import WorkingStep


class ResourceCode(models.TextChoices):
    TI_POWDER = "TI_POWDER", "Ti-6Al-4V Powder"
    PEEK_FILAMENT = "PEEK_FILAMENT", "PEEK Filament"
    STERILE_PACK = "STERILE_PACK", "Autoclave Sterile Pack"
    UDI_KIT = "UDI_KIT", "Sterile UDI Kit"


class ResourceCategory(models.TextChoices):
    RAW_BIOMATERIAL = "RAW_BIOMATERIAL", "Raw biomaterial"
    STERILE_CONSUMABLE = "STERILE_CONSUMABLE", "Sterile consumable"
    PACKAGING_KIT = "PACKAGING_KIT", "Packaging kit"


class AdjustmentReason(models.TextChoices):
    CYCLE_COUNT = "CYCLE_COUNT", "Cycle Count Variance"
    SCRAP = "SCRAP", "Scrap / Damage"
    OTHER = "OTHER", "Other Stock Correction"


def quantity(**kwargs):
    return models.DecimalField(max_digits=10, decimal_places=2, **kwargs)


class Resource(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=80)
    category = models.CharField(max_length=20, choices=ResourceCategory)
    unit = models.CharField(max_length=5, choices=[(unit, unit) for unit in ("g", "units")])
    total_stock = quantity()
    consumed_total = quantity(default=0)
    reserved_quantity = quantity(default=0)
    low_stock_threshold = quantity()
    active_lot_number = models.CharField(max_length=64, blank=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(total_stock__gte=F("consumed_total") + F("reserved_quantity"),
                            consumed_total__gte=0, reserved_quantity__gte=0, low_stock_threshold__gte=0),
                name="valid_pool_balance",
            ),
            models.CheckConstraint(
                condition=(
                    Q(category=ResourceCategory.RAW_BIOMATERIAL, unit="g")
                    | Q(category__in=[ResourceCategory.STERILE_CONSUMABLE, ResourceCategory.PACKAGING_KIT], unit="units")
                ),
                name="physical_resource_category_unit",
            ),
        ]

    @property
    def available_stock(self):
        return available_stock(self.total_stock, self.consumed_total)

    @property
    def unreserved_available(self):
        return unreserved_stock(self.total_stock, self.consumed_total, self.reserved_quantity)


class MaterialLot(models.Model):
    resource = models.ForeignKey(Resource, on_delete=models.PROTECT, related_name="lots")
    lot_number = models.CharField(max_length=64)
    total_stock = quantity()
    consumed_total = quantity(default=0)
    reserved_quantity = quantity(default=0)
    received_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["received_at", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["resource", "lot_number"], name="unique_material_lot_number"),
            models.CheckConstraint(
                condition=Q(total_stock__gte=F("consumed_total") + F("reserved_quantity"),
                            consumed_total__gte=0, reserved_quantity__gte=0),
                name="valid_material_lot_balance",
            ),
        ]

    @property
    def unreserved_available(self):
        return unreserved_stock(self.total_stock, self.consumed_total, self.reserved_quantity)


class MaterialTiming(models.TextChoices):
    START = "START", "On Step Start"
    COMPLETE = "COMPLETE", "On Step Complete"


class StepMaterialRequirement(models.Model):
    implant = models.ForeignKey(ImplantPiece, to_field="code", db_column="implant_category",
                                related_name="requirements", on_delete=models.CASCADE)
    timing = models.CharField(max_length=8, choices=MaterialTiming, default=MaterialTiming.START)
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="requirements")
    resource = models.ForeignKey(Resource, on_delete=models.PROTECT)
    baseline_quantity = quantity()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["implant", "step", "resource"], name="unique_recipe_resource"),
            models.CheckConstraint(condition=Q(baseline_quantity__gt=0), name="positive_baseline"),
        ]


class MaterialConsumptionLog(models.Model):
    order = models.ForeignKey(ManufacturingOrder, on_delete=models.PROTECT, related_name="consumption_logs")
    step_execution = models.ForeignKey(OrderStepExecution, on_delete=models.PROTECT, related_name="consumption_logs")
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT)
    resource = models.ForeignKey(Resource, on_delete=models.PROTECT, related_name="consumption_logs")
    quantity_consumed = quantity()
    station_code = models.CharField(max_length=40)
    lot_number_snapshot = models.CharField(max_length=64, blank=True)
    operator = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    operator_code_snapshot = models.CharField(max_length=32)
    logged_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["step_execution", "resource", "lot_number_snapshot"],
                                    name="unique_execution_lot_consumption"),
            models.CheckConstraint(condition=Q(quantity_consumed__gte=0), name="nonnegative_consumption"),
        ]


class ResourceReplenishmentLog(models.Model):
    resource = models.ForeignKey(Resource, on_delete=models.PROTECT, related_name="replenishment_logs")
    quantity_added = quantity()
    receiving_note = models.CharField(max_length=500, blank=True)
    lot_number = models.CharField(max_length=64)
    operator = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    operator_code_snapshot = models.CharField(max_length=32)
    logged_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(quantity_added__gt=0), name="positive_replenishment")]


class StockAdjustment(models.Model):
    lot = models.ForeignKey(MaterialLot, on_delete=models.PROTECT, related_name="adjustments")
    operator = models.ForeignKey(User, on_delete=models.PROTECT, related_name="+")
    reason = models.CharField(max_length=20, choices=AdjustmentReason)
    note = models.CharField(max_length=500, blank=True)
    previous_unreserved = quantity()
    new_unreserved = quantity()
    logged_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(previous_unreserved__gte=0, new_unreserved__gte=0)
                & ~Q(previous_unreserved=F("new_unreserved")),
                name="valid_stock_adjustment_counts",
            ),
        ]
