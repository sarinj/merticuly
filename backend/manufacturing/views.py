from django.core.paginator import Paginator
from django.db.models import Count, Exists, F, OuterRef, Q, TextField
from django.db.models.functions import Cast
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiExample, extend_schema
from rest_framework import serializers as fields
from rest_framework.response import Response
from rest_framework.views import APIView

from . import api_schema, movements, selectors, serializers, services
from .operators import current_operator, operator_data
from .models import Implant, MaterialConsumptionLog, OCCUPIED, OrderStepExecution, Priority, Resource, ResourceCode, Status, User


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


class MovementFilters(LedgerFilters):
    activity = fields.ChoiceField(choices=movements.ACTIVITIES, required=False)


def validate(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def paginate(queryset, filters, transform):
    paginator = Paginator(queryset, filters["page_size"])
    page = paginator.get_page(filters["page"])
    return {"count": paginator.count, "page": page.number, "page_size": paginator.per_page,
            "page_count": paginator.num_pages, "results": [transform(row) for row in page]}


class OperatorDirectoryView(APIView):
    @extend_schema(tags=["Operators"], summary="List active operators and the demo default", responses={
        200: api_schema.OperatorDirectory, 400: api_schema.ErrorResponse,
    })
    def get(self, request):
        return Response({
            "default": operator_data(current_operator()),
            "operators": [operator_data(user) for user in User.objects.filter(is_active=True)],
        })


class DashboardView(APIView):
    @extend_schema(tags=["Production"], summary="Get the dashboard summary", responses=api_schema.Dashboard)
    def get(self, request):
        return Response(selectors.dashboard())


class PipelineView(APIView):
    @extend_schema(tags=["Production"], summary="Get the pipeline, station availability, and alerts",
                   responses=api_schema.Pipeline)
    def get(self, request):
        return Response(selectors.pipeline())


class OrdersView(APIView):
    @extend_schema(tags=["Orders"], operation_id="list_orders", summary="List and filter manufacturing orders", parameters=[OrderFilters],
                   responses={200: api_schema.OrdersPage, 400: api_schema.ErrorResponse})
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

    @extend_schema(tags=["Orders"], summary="Queue a new manufacturing order", parameters=[api_schema.OPERATOR_ID],
                   request=serializers.CreateOrderSerializer,
                   responses={201: api_schema.OrderDetail, 400: api_schema.ErrorResponse})
    def post(self, request):
        order = services.create_order(operator=current_operator(request), **validate(serializers.CreateOrderSerializer, request.data))
        return Response(detail_payload(order.order_code), status=201)


def detail_payload(order_code):
    return selectors.order_detail(get_object_or_404(selectors.order_queryset(history=True), order_code=order_code))


class OrderView(APIView):
    @extend_schema(tags=["Orders"], summary="Get an order and its audit timeline", parameters=[api_schema.ORDER_CODE],
                   responses={200: api_schema.OrderDetail, 404: api_schema.ErrorResponse})
    def get(self, request, order_code):
        return Response(detail_payload(order_code))


@extend_schema(tags=["Order actions"], parameters=[api_schema.ORDER_CODE, api_schema.OPERATOR_ID], responses={
    200: api_schema.OrderDetail, 400: api_schema.ErrorResponse,
    404: api_schema.ErrorResponse, 409: api_schema.ErrorResponse,
})
class OrderActionView(APIView):
    def post(self, request, order_code):
        self.service(order_code, operator=current_operator(request), **validate(self.serializer_class, request.data))
        return Response(detail_payload(order_code))


@extend_schema(summary="Start a step and reserve its material")
class StartStepView(OrderActionView):
    serializer_class = serializers.StartStepSerializer
    service = staticmethod(services.start_step)


@extend_schema(summary="Record material use and advance the order",
               description="Set qa_verified to true. Submit an empty consumptions array for digital or inspection stages.",
               request={"application/json": serializers.CompleteStepSerializer},
               examples=[OpenApiExample("Complete a digital or inspection step",
                                        value={"qa_verified": True, "consumptions": []}, request_only=True)])
class CompleteStepView(OrderActionView):
    serializer_class = serializers.CompleteStepSerializer
    service = staticmethod(services.complete_step)


@extend_schema(summary="Place an order on quality hold")
class HoldOrderView(OrderActionView):
    serializer_class = serializers.HoldSerializer
    service = staticmethod(services.hold_order)


@extend_schema(summary="Resume an order or return it to rework",
               description="For REWORK, supply target_step_sequence and rework_note.")
class ResolveHoldView(OrderActionView):
    serializer_class = serializers.ResolveHoldSerializer
    service = staticmethod(services.resolve_hold)


class AnalyticsView(APIView):
    @extend_schema(tags=["Resources"], summary="Get material balances, lot inventory, and implant recipes",
                   responses=api_schema.InventoryAnalytics)
    def get(self, request):
        return Response(selectors.analytics())


class LedgerView(APIView):
    @extend_schema(tags=["Resources"], summary="List material consumption by lot", parameters=[LedgerFilters],
                   responses={200: api_schema.LedgerPage, 400: api_schema.ErrorResponse})
    def get(self, request):
        filters = validate(LedgerFilters, request.query_params)
        queryset = movements.annotated_consumptions().select_related("order", "step", "resource", "operator")
        if step := filters.get("step"):
            queryset = queryset.filter(step__sequence_number=step)
        if resource := filters.get("resource"):
            queryset = queryset.filter(resource__code=resource)
        if search := filters.get("search"):
            queryset = queryset.filter(Q(order__order_code__icontains=search) | Q(lot_number_snapshot__icontains=search) |
                                       Q(operator__name__icontains=search) | Q(operator_code_snapshot__icontains=search) | Q(station_code__icontains=search) |
                                       Q(resource__name__icontains=search))
        return Response(paginate(queryset.order_by("-logged_at", "-pk"), filters, selectors.ledger_data))


class ReplenishView(APIView):
    @extend_schema(tags=["Resources"], summary="Receive material stock", parameters=[api_schema.OPERATOR_ID],
                   request=serializers.ReplenishSerializer, responses={
                       201: api_schema.Pool, 400: api_schema.ErrorResponse, 404: api_schema.ErrorResponse,
                   })
    def post(self, request):
        pool = services.replenish_stock(operator=current_operator(request), **validate(serializers.ReplenishSerializer, request.data))
        return Response(selectors.pool_data(pool), status=201)


class StockMovementView(APIView):
    @extend_schema(tags=["Resources"], summary="List stock receipts, adjustments, and consumption",
                   parameters=[MovementFilters], responses={200: api_schema.StockMovementPage, 400: api_schema.ErrorResponse})
    def get(self, request):
        filters = validate(MovementFilters, request.query_params)
        return Response(paginate(movements.stock_movements(filters), filters, lambda row: row))


class StockAdjustmentView(APIView):
    @extend_schema(tags=["Resources"], summary="Correct a lot's unreserved count",
                   description="Send the last observed unreserved balance as expected_unreserved. A stale balance returns 409.",
                   parameters=[api_schema.OPERATOR_ID], request=serializers.StockAdjustmentSerializer, responses={
                       201: api_schema.StockAdjustmentResult, 400: api_schema.ErrorResponse,
                       404: api_schema.ErrorResponse, 409: api_schema.ErrorResponse,
                   })
    def post(self, request):
        adjustment = services.adjust_stock(
            operator=current_operator(request), **validate(serializers.StockAdjustmentSerializer, request.data),
        )
        return Response({"id": adjustment.pk, "unreserved_available": adjustment.new_unreserved}, status=201)
