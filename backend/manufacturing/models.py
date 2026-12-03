from django.db import models
from django.db.models import F, Q
from django.utils import timezone


class Implant(models.TextChoices):
    CRANIAL_TI = "CRANIAL_TI", "Custom Titanium Cranial Plate"
    MANDIBULAR_TI = "MANDIBULAR_TI", "Mandibular Reconstruction Plate"
    ORBITAL_TI = "ORBITAL_TI", "Orbital Floor Mesh Implant"
    CRANIAL_PEEK = "CRANIAL_PEEK", "PEEK Cranial Prosthesis"


class Status(models.TextChoices):
    QUEUED = "QUEUED", "Queued"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    ON_HOLD = "ON_HOLD", "Quality Hold"
    DISPATCHED = "DISPATCHED", "Dispatched"


OCCUPIED = (Status.IN_PROGRESS, Status.ON_HOLD)


class ExecutionStatus(models.TextChoices):
    QUEUED = "QUEUED", "Queued"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    ON_HOLD = "ON_HOLD", "Quality Hold"
    COMPLETED = "COMPLETED", "Completed"
    REWORKED = "REWORKED", "Reworked"


class Priority(models.TextChoices):
    URGENT = "URGENT", "Urgent"
    STANDARD = "STANDARD", "Standard"


class ResourceCode(models.TextChoices):
    TI_POWDER = "TI_POWDER", "Ti-6Al-4V Powder"
    PEEK_FILAMENT = "PEEK_FILAMENT", "PEEK Filament"
    STERILE_PACK = "STERILE_PACK", "Autoclave Sterile Pack"
    UDI_KIT = "UDI_KIT", "Sterile UDI Kit"


class ResourceCategory(models.TextChoices):
    RAW_BIOMATERIAL = "RAW_BIOMATERIAL", "Raw biomaterial"
    STERILE_CONSUMABLE = "STERILE_CONSUMABLE", "Sterile consumable"
    PACKAGING_KIT = "PACKAGING_KIT", "Packaging kit"


class Event(models.TextChoices):
    ORDER_CREATED = "ORDER_CREATED", "Order created"
    STEP_STARTED = "STEP_STARTED", "Step started"
    STEP_COMPLETED = "STEP_COMPLETED", "Step completed"
    ORDER_HELD = "ORDER_HELD", "Quality hold"
    HOLD_RESUMED = "HOLD_RESUMED", "Work resumed"
    SENT_TO_REWORK = "SENT_TO_REWORK", "Sent back to rework"
    ORDER_DISPATCHED = "ORDER_DISPATCHED", "UDI generated and dispatched"


def quantity(**kwargs):
    return models.DecimalField(max_digits=10, decimal_places=2, **kwargs)


class WorkingStep(models.Model):
    sequence_number = models.PositiveSmallIntegerField(unique=True)
    code = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    short_name = models.CharField(max_length=40)
    max_concurrent_capacity = models.PositiveSmallIntegerField()
    station_codes = models.JSONField(default=list)

    class Meta:
        ordering = ["sequence_number"]
        constraints = [
            models.CheckConstraint(condition=Q(sequence_number__range=(1, 5)), name="valid_step_sequence"),
            models.CheckConstraint(condition=Q(max_concurrent_capacity__gt=0), name="positive_step_capacity"),
        ]


class Station(models.Model):
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="stations")
    code = models.CharField(max_length=40)
    is_down = models.BooleanField(default=False)

    class Meta:
        ordering = ["code"]
        constraints = [models.UniqueConstraint(fields=["step", "code"], name="unique_step_station")]


class User(models.Model):
    operator_code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=80, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]


class AdjustmentReason(models.TextChoices):
    CYCLE_COUNT = "CYCLE_COUNT", "Cycle Count Variance"
    SCRAP = "SCRAP", "Scrap / Damage"
    OTHER = "OTHER", "Other Stock Correction"


class Resource(models.Model):
    code = models.CharField(max_length=20, unique=True, choices=ResourceCode)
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
                    Q(code__in=[ResourceCode.TI_POWDER, ResourceCode.PEEK_FILAMENT],
                      category=ResourceCategory.RAW_BIOMATERIAL, unit="g")
                    | Q(code=ResourceCode.STERILE_PACK, category=ResourceCategory.STERILE_CONSUMABLE, unit="units")
                    | Q(code=ResourceCode.UDI_KIT, category=ResourceCategory.PACKAGING_KIT, unit="units")
                ),
                name="physical_resource_code_category_unit",
            ),
        ]

    @property
    def available_stock(self):
        return self.total_stock - self.consumed_total

    @property
    def unreserved_available(self):
        return self.available_stock - self.reserved_quantity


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
        return self.total_stock - self.consumed_total - self.reserved_quantity


class StepMaterialRequirement(models.Model):
    implant_category = models.CharField(max_length=20, choices=Implant)
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="requirements")
    resource = models.ForeignKey(Resource, on_delete=models.PROTECT)
    baseline_quantity = quantity()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["implant_category", "step", "resource"], name="unique_recipe_resource"),
            models.CheckConstraint(condition=Q(baseline_quantity__gt=0), name="positive_baseline"),
        ]


class ManufacturingOrder(models.Model):
    order_code = models.CharField(max_length=32, unique=True)
    case_reference = models.CharField(max_length=12, db_index=True)
    hospital_code = models.CharField(max_length=24)
    implant_category = models.CharField(max_length=20, choices=Implant)
    priority = models.CharField(max_length=8, choices=Priority, default=Priority.STANDARD)
    status = models.CharField(max_length=12, choices=Status, default=Status.QUEUED)
    current_step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="current_orders")
    target_delivery_date = models.DateField()
    udi_code = models.CharField(max_length=32, null=True, blank=True, unique=True)
    active_material_lot = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)


class OrderStepExecution(models.Model):
    order = models.ForeignKey(ManufacturingOrder, on_delete=models.PROTECT, related_name="step_executions")
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="executions")
    attempt_number = models.PositiveSmallIntegerField(default=1)
    status = models.CharField(max_length=12, choices=ExecutionStatus, default=ExecutionStatus.QUEUED)
    station_code = models.CharField(max_length=40, blank=True)
    started_by_operator = models.CharField(max_length=32, blank=True)
    started_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    completed_by_operator = models.CharField(max_length=32, blank=True)
    completed_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    qa_verified = models.BooleanField(default=False)
    hold_reason = models.CharField(max_length=240, blank=True)
    held_by_operator = models.CharField(max_length=32, blank=True)
    held_by = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    rework_note = models.CharField(max_length=500, blank=True)
    reserved_snapshot = models.JSONField(default=dict)
    reserved_lots = models.JSONField(default=dict)
    queued_at = models.DateTimeField(default=timezone.now)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["order", "step", "attempt_number"], name="unique_step_attempt"),
            models.UniqueConstraint(fields=["order"], condition=Q(status__in=[Status.QUEUED, *OCCUPIED]),
                                    name="one_open_execution_per_order"),
            models.UniqueConstraint(fields=["step", "station_code"], condition=Q(status__in=OCCUPIED),
                                    name="one_execution_per_occupied_station"),
            models.CheckConstraint(condition=Q(attempt_number__gt=0), name="positive_attempt"),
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


class OrderAuditEvent(models.Model):
    order = models.ForeignKey(ManufacturingOrder, on_delete=models.PROTECT, related_name="audit_events")
    event_type = models.CharField(max_length=20, choices=Event)
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, null=True)
    operator = models.ForeignKey(User, on_delete=models.PROTECT, null=True, related_name="+")
    operator_code_snapshot = models.CharField(max_length=32, blank=True)
    title = models.CharField(max_length=100)
    detail = models.TextField()
    resource_summary_badge = models.CharField(max_length=240, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ["created_at", "id"]
