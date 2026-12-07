from django.db.models import Case, Count, Exists, F, OuterRef, Q, Subquery, TextField, Value, When
from django.db.models.functions import Cast, Coalesce, Concat

from ...domain.inventory import MOVEMENT_KINDS
from ...models import AdjustmentReason, ExecutionStatus, MaterialConsumptionLog, MaterialLot, ResourceReplenishmentLog, StockAdjustment


def annotated_consumptions():
    siblings = MaterialConsumptionLog.objects.filter(
        step_execution_id=OuterRef("step_execution_id"), resource_id=OuterRef("resource_id"),
    ).order_by()
    split_count = siblings.values("step_execution_id").annotate(count=Count("pk")).values("count")
    prior_count = siblings.filter(pk__lt=OuterRef("pk")).values("step_execution_id").annotate(count=Count("pk")).values("count")
    closed_lot = MaterialLot.objects.filter(
        resource_id=OuterRef("resource_id"), lot_number=OuterRef("lot_number_snapshot"),
        total_stock=F("consumed_total"),
    )
    return MaterialConsumptionLog.objects.annotate(
        split_count=Subquery(split_count), split_index=Coalesce(Subquery(prior_count), 0) + 1,
        lot_closed=Exists(closed_lot),
    )


def stock_movements(filters):
    consumption = annotated_consumptions().annotate(
        kind=Value("CONSUMPTION"), order_code=F("order__order_code"), reference=F("order__order_code"),
        activity_label=Concat(
            Value("Step "), Cast("step__sequence_number", TextField()), Value(" · "), F("step__short_name"),
            Case(When(step_execution__status=ExecutionStatus.REWORKED, then=Value(" · Rework")), default=Value("")),
            output_field=TextField(),
        ),
        material_code=F("resource__code"), material_name=F("resource__name"), unit=F("resource__unit"),
        material_lot=F("lot_number_snapshot"), change=-F("quantity_consumed"),
        ledger_note=F("step_execution__rework_note"),
        operator_name=Coalesce("operator__name", "operator_code_snapshot"),
    )
    replenishment = ResourceReplenishmentLog.objects.annotate(
        kind=Value("REPLENISHMENT"), order_code=Value(""), reference=Value("Lot Receipt"),
        activity_label=Value("Replenishment"), material_code=F("resource__code"), material_name=F("resource__name"),
        unit=F("resource__unit"), material_lot=F("lot_number"), change=F("quantity_added"),
        ledger_note=F("receiving_note"), operator_name=Coalesce("operator__name", "operator_code_snapshot"),
        split_count=Value(1), split_index=Value(1), lot_closed=Value(False),
    )
    adjustment = StockAdjustment.objects.annotate(
        kind=Value("ADJUSTMENT"), order_code=Value(""),
        reference=Case(*(When(reason=reason, then=Value(label)) for reason, label in AdjustmentReason.choices)),
        activity_label=Value("Stock Adjustment"), material_code=F("lot__resource__code"),
        material_name=F("lot__resource__name"), unit=F("lot__resource__unit"), material_lot=F("lot__lot_number"),
        change=F("new_unreserved") - F("previous_unreserved"), ledger_note=F("note"), operator_name=F("operator__name"),
        split_count=Value(1), split_index=Value(1), lot_closed=Value(False),
    )
    querysets = dict(zip(MOVEMENT_KINDS, (consumption, replenishment, adjustment), strict=True))
    selected = filters.get("activity")
    columns = (
        "id", "kind", "logged_at", "order_code", "reference", "activity_label", "material_name",
        "material_lot", "unit", "change", "ledger_note", "operator_name", "split_index", "split_count", "lot_closed",
    )
    rows = []
    for kind, queryset in querysets.items():
        if selected and selected != kind:
            continue
        if step := filters.get("step"):
            queryset = queryset.filter(step__sequence_number=step) if kind == "CONSUMPTION" else queryset.none()
        if material := filters.get("resource"):
            queryset = queryset.filter(material_code=material)
        if search := filters.get("search"):
            queryset = queryset.filter(
                Q(reference__icontains=search) | Q(material_lot__icontains=search)
                | Q(operator_name__icontains=search) | Q(material_name__icontains=search)
                | Q(ledger_note__icontains=search),
            )
        rows.append(queryset.order_by().values(*columns))
    head, *tail = rows
    return (head.union(*tail, all=True) if tail else head).order_by("-logged_at", "kind", "-id")
