from django.core.paginator import Paginator
from django.db.models import Count, Exists, F, OuterRef, Q, Subquery, TextField
from django.db.models.functions import Cast, Coalesce
from django.shortcuts import get_object_or_404
from rest_framework import serializers as fields
from rest_framework.response import Response
from rest_framework.views import APIView

from . import selectors, serializers, services
from .models import Implant, MaterialConsumptionLog, MaterialLot, OCCUPIED, OrderStepExecution, Priority, Resource, ResourceCode, Status


class PageFilters(fields.Serializer):
    search = fields.CharField(max_length=100, required=False, allow_blank=True)
    step = fields.IntegerField(min_value=1, max_value=5, required=False)
    page = fields.IntegerField(min_value=1, default=1)
    page_size = fields.IntegerField(min_value=1, max_value=100, default=12)


ORDERING = ["order_code", "case_reference", "implant_category", "current_step__sequence_number",
            "status", "priority", "target_delivery_date", "created_at"]


class OrderFilters(PageFilters):
    status = fields.ChoiceField(choices=Status, required=False)
    implant_category = fields.ChoiceField(choices=Implant, required=False)
    priority = fields.ChoiceField(choices=Priority, required=False)
    ordering = fields.ChoiceField(choices=[*ORDERING, *(f"-{field}" for field in ORDERING)], required=False)


class LedgerFilters(PageFilters):
    resource = fields.ChoiceField(choices=ResourceCode, required=False)


def validate(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def paginate(queryset, filters, transform):
    paginator = Paginator(queryset, filters["page_size"])
    page = paginator.get_page(filters["page"])
    return {"count": paginator.count, "page": page.number, "page_size": paginator.per_page,
            "page_count": paginator.num_pages, "results": [transform(row) for row in page]}


class DashboardView(APIView):
    def get(self, request):
        return Response(selectors.dashboard())


class PipelineView(APIView):
    def get(self, request):
        return Response(selectors.pipeline())


class OrdersView(APIView):
    def get(self, request):
        filters = validate(OrderFilters, request.query_params)
        queryset = selectors.order_queryset()
        if step := filters.get("step"):
            queryset = queryset.filter(current_step__sequence_number=step)
        for key in ("implant_category", "priority"):
            if key in filters:
                queryset = queryset.filter(**{key: filters[key]})
        if search := filters.get("search"):
            historical = MaterialConsumptionLog.objects.filter(order_id=OuterRef("pk"), lot_number_snapshot__icontains=search)
            reserved = OrderStepExecution.objects.filter(order_id=OuterRef("pk"), status__in=OCCUPIED).annotate(
                lots_text=Cast("reserved_lots", TextField()),
            ).filter(lots_text__icontains=search)
            queryset = queryset.filter(Q(order_code__icontains=search) | Q(case_reference__icontains=search) |
                                       Q(active_material_lot__icontains=search) | Q(udi_code__icontains=search) |
                                       Q(Exists(historical)) | Q(Exists(reserved)))
        counts = {row["status"]: row["total"] for row in queryset.order_by().values("status").annotate(total=Count("pk"))}
        if status := filters.get("status"):
            queryset = queryset.filter(status=status)
        default = ("current_step__sequence_number", F("completed_at").desc(nulls_first=True), "id")
        ordering = (filters["ordering"], "id") if "ordering" in filters else default
        recipes = selectors.recipes_by_step()
        pools = {pool.code: pool for pool in Resource.objects.all()}
        return Response({
            **paginate(queryset.order_by(*ordering), filters, lambda order: selectors.order_data(order, recipes=recipes, pools=pools)),
            "facets": {"all": sum(counts.values()), "in_progress": counts.get(Status.IN_PROGRESS, 0),
                       "hold": counts.get(Status.ON_HOLD, 0), "queued": counts.get(Status.QUEUED, 0),
                       "dispatched": counts.get(Status.DISPATCHED, 0)},
        })

    def post(self, request):
        order = services.create_order(**validate(serializers.CreateOrderSerializer, request.data))
        return Response(detail_payload(order.order_code), status=201)


def detail_payload(order_code):
    return selectors.order_detail(get_object_or_404(selectors.order_queryset(history=True), order_code=order_code))


class OrderView(APIView):
    def get(self, request, order_code):
        return Response(detail_payload(order_code))


class OrderActionView(APIView):
    action_name = ""

    def post(self, request, order_code):
        serializer, service = {
            "start-step": (serializers.StartStepSerializer, services.start_step),
            "complete-step": (serializers.CompleteStepSerializer, services.complete_step),
            "hold": (serializers.HoldSerializer, services.hold_order),
            "resolve-hold": (serializers.ResolveHoldSerializer, services.resolve_hold),
        }[self.action_name]
        service(order_code, **validate(serializer, request.data))
        return Response(detail_payload(order_code))


class AnalyticsView(APIView):
    def get(self, request):
        return Response(selectors.analytics())


class LedgerView(APIView):
    def get(self, request):
        filters = validate(LedgerFilters, request.query_params)
        siblings = MaterialConsumptionLog.objects.filter(
            step_execution_id=OuterRef("step_execution_id"), resource_id=OuterRef("resource_id"),
        ).order_by()
        split_count = siblings.values("step_execution_id").annotate(count=Count("pk")).values("count")
        prior_count = siblings.filter(pk__lt=OuterRef("pk")).values("step_execution_id").annotate(count=Count("pk")).values("count")
        closed_lot = MaterialLot.objects.filter(
            resource_id=OuterRef("resource_id"), lot_number=OuterRef("lot_number_snapshot"),
            total_stock=F("consumed_total"),
        )
        queryset = MaterialConsumptionLog.objects.select_related("order", "step", "resource").annotate(
            split_count=Subquery(split_count), split_index=Coalesce(Subquery(prior_count), 0) + 1,
            lot_closed=Exists(closed_lot),
        )
        if step := filters.get("step"):
            queryset = queryset.filter(step__sequence_number=step)
        if resource := filters.get("resource"):
            queryset = queryset.filter(resource__code=resource)
        if search := filters.get("search"):
            queryset = queryset.filter(Q(order__order_code__icontains=search) | Q(lot_number_snapshot__icontains=search) |
                                       Q(operator_id__icontains=search) | Q(station_code__icontains=search) |
                                       Q(resource__name__icontains=search))
        return Response(paginate(queryset.order_by("-logged_at", "-pk"), filters, selectors.ledger_data))


class ReplenishView(APIView):
    def post(self, request):
        pool = services.replenish_stock(**validate(serializers.ReplenishSerializer, request.data))
        return Response(selectors.pool_data(pool), status=201)
