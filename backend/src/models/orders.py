from django.db import models
from django.db.models import Q
from django.utils import timezone

from ..domain.orders import OrderStatus
from .operators import User
from .production import WorkingStep


class Implant(models.TextChoices):
    CRANIAL_TI = "CRANIAL_TI", "Custom Titanium Cranial Plate"
    MANDIBULAR_TI = "MANDIBULAR_TI", "Mandibular Reconstruction Plate"
    ORBITAL_TI = "ORBITAL_TI", "Orbital Floor Mesh Implant"
    CRANIAL_PEEK = "CRANIAL_PEEK", "PEEK Cranial Prosthesis"


class ImplantPiece(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=100)
    is_active = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["id"]


class Status(models.TextChoices):
    QUEUED = OrderStatus.QUEUED.value, OrderStatus.QUEUED.label
    IN_PROGRESS = OrderStatus.IN_PROGRESS.value, OrderStatus.IN_PROGRESS.label
    ON_HOLD = OrderStatus.ON_HOLD.value, OrderStatus.ON_HOLD.label
    DISPATCHED = OrderStatus.DISPATCHED.value, OrderStatus.DISPATCHED.label


OCCUPIED = (Status.IN_PROGRESS, Status.ON_HOLD)


class ExecutionStatus(models.TextChoices):
    QUEUED = Status.QUEUED.value, Status.QUEUED.label
    IN_PROGRESS = Status.IN_PROGRESS.value, Status.IN_PROGRESS.label
    ON_HOLD = Status.ON_HOLD.value, Status.ON_HOLD.label
    COMPLETED = "COMPLETED", "Completed"
    REWORKED = "REWORKED", "Reworked"
    RETURNED = "RETURNED", "Returned to queue"


class Priority(models.TextChoices):
    URGENT = "URGENT", "Urgent"
    STANDARD = "STANDARD", "Standard"


class Event(models.TextChoices):
    ORDER_CREATED = "ORDER_CREATED", "Order created"
    STEP_STARTED = "STEP_STARTED", "Step started"
    RETURNED_TO_QUEUE = "RETURNED_TO_QUEUE", "Returned to queue"
    STEP_COMPLETED = "STEP_COMPLETED", "Step completed"
    ORDER_HELD = "ORDER_HELD", "Quality hold"
    HOLD_RESUMED = "HOLD_RESUMED", "Work resumed"
    SENT_TO_REWORK = "SENT_TO_REWORK", "Sent back to rework"
    ORDER_DISPATCHED = "ORDER_DISPATCHED", "UDI generated and dispatched"


class ManufacturingOrder(models.Model):
    order_code = models.CharField(max_length=32, unique=True)
    case_reference = models.CharField(max_length=12, db_index=True)
    hospital_code = models.CharField(max_length=24)
    implant_category = models.CharField(max_length=20)
    implant_name = models.CharField(max_length=100)
    recipe_revision = models.PositiveIntegerField(default=1)
    recipe_snapshot = models.JSONField(default=list)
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
