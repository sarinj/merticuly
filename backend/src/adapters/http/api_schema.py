from drf_spectacular.utils import OpenApiExample, OpenApiParameter, extend_schema_serializer
from rest_framework import serializers as fields

from ...models import Event, ExecutionStatus, Priority, ResourceCategory, Status
from ...domain.inventory import MOVEMENT_KINDS


ORDER_CODE = OpenApiParameter(
    "order_code", str, OpenApiParameter.PATH, required=True,
    description="Manufacturing order identifier.", examples=[OpenApiExample("Seeded order", value="ORD-2026-084")],
)
OPERATOR_ID = OpenApiParameter(
    "X-Operator-Id", int, OpenApiParameter.HEADER,
    description="Active operator ID from GET /api/v1/operators/. Omit to use the configured demo operator.",
)


class ErrorResponse(fields.Serializer):
    code = fields.CharField()
    message = fields.CharField()
    field_errors = fields.DictField()


class Operator(fields.Serializer):
    id = fields.IntegerField()
    operator_code = fields.CharField()
    name = fields.CharField()
    role = fields.CharField()


class OperatorDirectory(fields.Serializer):
    default = Operator()
    operators = Operator(many=True)


class Step(fields.Serializer):
    sequence_number = fields.IntegerField()
    code = fields.CharField()
    name = fields.CharField()
    short_name = fields.CharField()
    max_concurrent_capacity = fields.IntegerField()


class Pool(fields.Serializer):
    code = fields.CharField(max_length=20)
    name = fields.CharField()
    category = fields.ChoiceField(choices=ResourceCategory)
    unit = fields.ChoiceField(choices=("g", "units"))
    total_stock = fields.FloatField()
    consumed_total = fields.FloatField()
    reserved_quantity = fields.FloatField()
    available_stock = fields.FloatField()
    unreserved_available = fields.FloatField()
    low_stock_threshold = fields.FloatField()
    active_lot_number = fields.CharField()
    low_stock = fields.BooleanField()


class LotOption(fields.Serializer):
    lot_number = fields.CharField()
    deductible_quantity = fields.FloatField()
    unreserved_available = fields.FloatField()


class Requirement(fields.Serializer):
    timing = fields.ChoiceField(choices=["START", "COMPLETE"])
    allocatable_unreserved = fields.FloatField()
    resource_code = fields.CharField(max_length=20)
    name = fields.CharField()
    unit = fields.ChoiceField(choices=("g", "units"))
    category = fields.ChoiceField(choices=ResourceCategory)
    baseline_quantity = fields.FloatField()
    reserved_quantity = fields.FloatField(allow_null=True)
    active_lot_number = fields.CharField()
    reserved_lots = fields.DictField(child=fields.CharField())
    unreserved_available = fields.FloatField()
    deficit = fields.FloatField()
    lot_options = LotOption(many=True, required=False)


class StepExecution(fields.Serializer):
    id = fields.IntegerField()
    attempt_number = fields.IntegerField()
    status = fields.ChoiceField(choices=ExecutionStatus)
    station_code = fields.CharField()
    queued_at = fields.DateTimeField()
    started_at = fields.DateTimeField(allow_null=True)
    completed_at = fields.DateTimeField(allow_null=True)
    hold_id = fields.IntegerField(allow_null=True, help_text="The current quality hold's audit event ID.")
    hold_reason = fields.CharField()
    held_by_operator = fields.CharField()
    qa_verified = fields.BooleanField()
    reserved_snapshot = fields.DictField(child=fields.CharField())
    requirements = Requirement(many=True, required=False)


class Order(fields.Serializer):
    primary_material_name = fields.CharField(allow_null=True)
    order_code = fields.CharField()
    case_reference = fields.CharField()
    hospital_code = fields.CharField()
    implant_category = fields.CharField(max_length=20)
    implant_name = fields.CharField()
    priority = fields.ChoiceField(choices=Priority)
    status = fields.ChoiceField(choices=Status)
    current_step = Step()
    target_delivery_date = fields.DateField()
    udi_code = fields.CharField(allow_null=True)
    active_material_lot = fields.CharField()
    created_at = fields.DateTimeField()
    completed_at = fields.DateTimeField(allow_null=True)
    overdue = fields.BooleanField()
    current_execution = StepExecution(allow_null=True)


class Station(fields.Serializer):
    code = fields.CharField()
    occupied = fields.BooleanField()
    is_down = fields.BooleanField()


class StepProgress(Step):
    status = fields.ChoiceField(choices=ExecutionStatus, allow_null=True)


class AuditLot(fields.Serializer):
    name = fields.CharField()
    resource_code = fields.CharField(max_length=20)
    unit = fields.ChoiceField(choices=("g", "units"))
    lot_number = fields.CharField()
    quantity = fields.FloatField()


class AuditEvent(fields.Serializer):
    id = fields.IntegerField()
    event_type = fields.ChoiceField(choices=Event)
    operator_id = fields.IntegerField(allow_null=True)
    operator_name = fields.CharField()
    title = fields.CharField()
    detail = fields.CharField()
    station_code = fields.CharField(allow_null=True)
    lots = AuditLot(many=True)
    resource_summary_badge = fields.CharField()
    created_at = fields.DateTimeField()
    step = Step(allow_null=True)


class OrderDetail(Order):
    stations = Station(many=True)
    progress = StepProgress(many=True)
    audit_events = AuditEvent(many=True)


class Page(fields.Serializer):
    count = fields.IntegerField()
    page = fields.IntegerField()
    page_size = fields.IntegerField()
    page_count = fields.IntegerField()


class OrderFacets(fields.Serializer):
    all = fields.IntegerField()
    in_progress = fields.IntegerField()
    hold = fields.IntegerField()
    queued = fields.IntegerField()
    dispatched = fields.IntegerField()


class ImplantOption(fields.Serializer):
    code = fields.CharField()
    name = fields.CharField()


class OrdersPage(Page):
    implant_options = ImplantOption(many=True)
    results = Order(many=True)
    facets = OrderFacets()


class FloorStep(Step):
    occupied_stations = fields.ListField(child=fields.CharField())
    available_stations = fields.ListField(child=fields.CharField())
    down_stations = fields.ListField(child=fields.CharField())
    active_orders = Order(many=True)
    queued_orders = Order(many=True)
    active_count = fields.IntegerField()
    hold_count = fields.IntegerField()
    is_bottleneck = fields.BooleanField()


class ReservationSummary(fields.Serializer):
    code = fields.CharField(max_length=20)
    name = fields.CharField()
    unit = fields.ChoiceField(choices=("g", "units"))
    reserved_quantity = fields.FloatField()
    unreserved_available = fields.FloatField()


@extend_schema_serializer(deprecate_fields=("udi_verified_count",))
class Dashboard(fields.Serializer):
    active_count = fields.IntegerField()
    on_schedule_count = fields.IntegerField()
    overdue_count = fields.IntegerField()
    urgent_case_count = fields.IntegerField(
        help_text="Distinct urgent hospital cases with active orders due today or tomorrow in the shop's time zone."
    )
    hold_count = fields.IntegerField(help_text="Active orders on quality hold.")
    stock_locked_count = fields.IntegerField(help_text="Queued orders with insufficient material to start the current step.")
    qc_passed_count = fields.IntegerField(help_text="Dispatched orders with a verified, completed QC inspection.")
    stage_counts = fields.ListField(child=fields.IntegerField())
    active_reservations_summary = ReservationSummary(many=True)
    dispatched_count = fields.IntegerField()
    udi_generated_count = fields.IntegerField()
    udi_verified_count = fields.IntegerField(help_text="Legacy v1 alias for udi_generated_count.")
    steps = FloorStep(many=True)
    active_orders = Order(many=True)
    resource_pools = Pool(many=True)


class DeficitForecast(Requirement):
    order_code = fields.CharField()
    step_sequence = fields.IntegerField()


class Pipeline(fields.Serializer):
    steps = FloorStep(many=True)
    resource_pools = Pool(many=True)
    bottleneck_alerts = fields.ListField(child=fields.IntegerField())
    hold_alerts = Order(many=True)
    deficit_forecasts = DeficitForecast(many=True)


class InventoryLot(fields.Serializer):
    lot_number = fields.CharField()
    consumed_total = fields.FloatField()
    reserved_quantity = fields.FloatField()
    unreserved_available = fields.FloatField()
    reserved_count = fields.IntegerField()
    closed = fields.BooleanField()


class InventoryPool(Pool):
    allocatable_unreserved = fields.FloatField()
    steps = Step(many=True)
    reserved_count = fields.IntegerField()
    lots = InventoryLot(many=True)


class MaterialBreakdown(fields.Serializer):
    resource_code = fields.CharField(max_length=20)
    name = fields.CharField()
    unit = fields.ChoiceField(choices=("g", "units"))
    consumed = fields.FloatField()
    reserved = fields.FloatField()
    reserved_count = fields.IntegerField()


class StepBreakdown(fields.Serializer):
    step = Step()
    material = MaterialBreakdown(many=True)


class RecipeRequirement(fields.Serializer):
    step_sequence = fields.IntegerField()
    resource_code = fields.CharField(max_length=20)
    baseline_quantity = fields.FloatField()


class InventoryAnalytics(fields.Serializer):
    implant_options = ImplantOption(many=True)
    resource_pools = InventoryPool(many=True)
    step_breakdown = StepBreakdown(many=True)
    recipe_matrix = fields.DictField(child=RecipeRequirement(many=True))


class LedgerEntry(fields.Serializer):
    id = fields.IntegerField()
    logged_at = fields.DateTimeField()
    order_code = fields.CharField()
    step = Step()
    resource_code = fields.CharField(max_length=20)
    resource_name = fields.CharField()
    unit = fields.ChoiceField(choices=("g", "units"))
    quantity_consumed = fields.FloatField()
    station_code = fields.CharField()
    lot_number_snapshot = fields.CharField()
    operator_id = fields.IntegerField(allow_null=True)
    operator_name = fields.CharField()
    split_index = fields.IntegerField()
    split_count = fields.IntegerField()
    lot_closed = fields.BooleanField()


class LedgerPage(Page):
    results = LedgerEntry(many=True)


class StockMovement(fields.Serializer):
    id = fields.IntegerField()
    kind = fields.ChoiceField(choices=MOVEMENT_KINDS)
    logged_at = fields.DateTimeField()
    order_code = fields.CharField()
    reference = fields.CharField()
    activity_label = fields.CharField()
    material_name = fields.CharField()
    material_lot = fields.CharField()
    unit = fields.ChoiceField(choices=("g", "units"))
    change = fields.FloatField()
    ledger_note = fields.CharField()
    operator_name = fields.CharField()
    split_index = fields.IntegerField()
    split_count = fields.IntegerField()
    lot_closed = fields.BooleanField()


class StockMovementPage(Page):
    results = StockMovement(many=True)


class StockAdjustmentResult(fields.Serializer):
    id = fields.IntegerField()
    unreserved_available = fields.FloatField()
