from dataclasses import asdict

from drf_spectacular.utils import OpenApiExample, extend_schema
from rest_framework.authentication import BasicAuthentication
from rest_framework.parsers import JSONParser
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from ...application.ports import Intake
from ..django.operators import as_actor
from ...bootstrap import inventory, operator_directory, orders, queries, resolve_actor
from ...domain.errors import InvalidFields
from ...domain.inventory import Consumption
from . import api_schema, serializers
from .filters import LedgerFilters, MovementFilters, OrderFilters, validate


def current_actor(request):
    selected = request.headers.get("X-Operator-Id")
    if selected is None:
        return resolve_actor(None)
    if not (selected.isascii() and selected.isdecimal() and len(selected) <= 18):
        raise InvalidFields({"operator": "Choose an active operator from the sidebar."})
    return resolve_actor(int(selected))


class OperatorDirectoryView(APIView):
    @extend_schema(tags=["Operators"], summary="List active operators and the demo default", responses={
        200: api_schema.OperatorDirectory, 400: api_schema.ErrorResponse,
    })
    def get(self, request):
        return Response(operator_directory())


class DashboardView(APIView):
    @extend_schema(tags=["Production"], summary="Get the dashboard summary", responses=api_schema.Dashboard)
    def get(self, request):
        return Response(queries.dashboard())


class PipelineView(APIView):
    @extend_schema(tags=["Production"], summary="Get the pipeline, station availability, and alerts",
                   responses=api_schema.Pipeline)
    def get(self, request):
        return Response(queries.pipeline())


class OrdersView(APIView):
    @extend_schema(tags=["Orders"], operation_id="list_orders", summary="List and filter manufacturing orders", parameters=[OrderFilters],
                   responses={200: api_schema.OrdersPage, 400: api_schema.ErrorResponse})
    def get(self, request):
        return Response(queries.orders_page(**validate(OrderFilters, request.query_params)))

    @extend_schema(tags=["Orders"], summary="Queue a new manufacturing order", parameters=[api_schema.OPERATOR_ID],
                   request=serializers.CreateOrderSerializer,
                   responses={201: api_schema.OrderDetail, 400: api_schema.ErrorResponse})
    def post(self, request):
        actor = current_actor(request)
        intake = Intake(**validate(serializers.CreateOrderSerializer, request.data))
        order = orders.create_order(intake, operator=actor)
        return Response(queries.order_detail(order.order_code), status=201)


class OrderView(APIView):
    @extend_schema(tags=["Orders"], summary="Get an order and its audit timeline", parameters=[api_schema.ORDER_CODE],
                   responses={200: api_schema.OrderDetail, 404: api_schema.ErrorResponse})
    def get(self, request, order_code):
        return Response(queries.order_detail(order_code))


@extend_schema(tags=["Order actions"], parameters=[api_schema.ORDER_CODE, api_schema.OPERATOR_ID], responses={
    200: api_schema.OrderDetail, 400: api_schema.ErrorResponse,
    404: api_schema.ErrorResponse, 409: api_schema.ErrorResponse,
})
class OrderActionView(APIView):
    def post(self, request, order_code):
        actor = current_actor(request)
        self.service(order_code, operator=actor, **self.command_arguments(request.data))
        return Response(queries.order_detail(order_code))

    def command_arguments(self, data):
        return validate(self.serializer_class, data)


@extend_schema(summary="Start a step and reserve its material")
class StartStepView(OrderActionView):
    serializer_class = serializers.StartStepSerializer
    service = staticmethod(orders.start_step)


@extend_schema(summary="Return an accidentally started order to the same queue",
               description="Confirm that work has not begun. Releases this attempt's station and reserved lots.",
               request={"application/json": serializers.ReturnToQueueSerializer})
class ReturnToQueueView(OrderActionView):
    parser_classes = [JSONParser]
    serializer_class = serializers.ReturnToQueueSerializer
    service = staticmethod(orders.return_to_queue)


@extend_schema(summary="Record material use and advance the order",
               description="Set qa_verified to true. Submit an empty consumptions array for digital or inspection stages.",
               request={"application/json": serializers.CompleteStepSerializer},
               examples=[OpenApiExample("Complete a digital or inspection step",
                                        value={"qa_verified": True, "consumptions": []}, request_only=True)])
class CompleteStepView(OrderActionView):
    serializer_class = serializers.CompleteStepSerializer
    service = staticmethod(orders.complete_step)

    def command_arguments(self, data):
        values = super().command_arguments(data)
        return {**values, "consumptions": tuple(Consumption(**row) for row in values["consumptions"])}


@extend_schema(summary="Place an order on quality hold")
class HoldOrderView(OrderActionView):
    serializer_class = serializers.HoldSerializer
    service = staticmethod(orders.hold_order)


class CanReleaseQualityHold(BasePermission):
    message = "An active quality reviewer with hold release permission must sign off."

    def has_permission(self, request, view):
        operator = getattr(request.user, "manufacturing_operator", None)
        return bool(operator and operator.is_active and request.user.has_perm("manufacturing.release_quality_hold"))


class ResolveHoldView(APIView):
    authentication_classes = [BasicAuthentication]
    permission_classes = [IsAuthenticated, CanReleaseQualityHold]
    parser_classes = [JSONParser]

    @extend_schema(tags=["Order actions"], summary="Resume an order or return it to rework",
                   description="Sign with QA credentials. For REWORK, supply target_step_sequence, rework_note and "
                               "consumptions. Enter actual use by lot, or [] to confirm no material was used.",
                   parameters=[api_schema.ORDER_CODE], request=serializers.ResolveHoldSerializer, responses={
                       200: api_schema.OrderDetail, 400: api_schema.ErrorResponse, 401: api_schema.ErrorResponse,
                       403: api_schema.ErrorResponse, 404: api_schema.ErrorResponse, 409: api_schema.ErrorResponse,
                   })
    def post(self, request, order_code):
        decision = validate(serializers.ResolveHoldSerializer, request.data)
        if "consumptions" in decision:
            decision["consumptions"] = tuple(Consumption(**row) for row in decision["consumptions"])
        orders.resolve_hold(order_code, operator=as_actor(request.user.manufacturing_operator), **decision)
        return Response(queries.order_detail(order_code))


class AnalyticsView(APIView):
    @extend_schema(tags=["Resources"], summary="Get material balances, lot inventory, and implant recipes",
                   responses=api_schema.InventoryAnalytics)
    def get(self, request):
        return Response(queries.analytics())


class LedgerView(APIView):
    @extend_schema(tags=["Resources"], summary="List material consumption by lot", parameters=[LedgerFilters],
                   responses={200: api_schema.LedgerPage, 400: api_schema.ErrorResponse})
    def get(self, request):
        return Response(queries.ledger_page(**validate(LedgerFilters, request.query_params)))


class ReplenishView(APIView):
    @extend_schema(tags=["Resources"], summary="Receive material stock", parameters=[api_schema.OPERATOR_ID],
                   request=serializers.ReplenishSerializer, responses={
                       201: api_schema.Pool, 400: api_schema.ErrorResponse, 404: api_schema.ErrorResponse,
                   })
    def post(self, request):
        pool = inventory.replenish_stock(operator=current_actor(request), **validate(serializers.ReplenishSerializer, request.data))
        return Response(queries.pool_data(pool), status=201)


class StockMovementView(APIView):
    @extend_schema(tags=["Resources"], summary="List stock receipts, adjustments, and consumption",
                   parameters=[MovementFilters], responses={200: api_schema.StockMovementPage, 400: api_schema.ErrorResponse})
    def get(self, request):
        return Response(queries.movements_page(**validate(MovementFilters, request.query_params)))


class StockAdjustmentView(APIView):
    @extend_schema(tags=["Resources"], summary="Correct a lot's unreserved count",
                   description="Send the last observed unreserved balance as expected_unreserved. A stale balance returns 409.",
                   parameters=[api_schema.OPERATOR_ID], request=serializers.StockAdjustmentSerializer, responses={
                       201: api_schema.StockAdjustmentResult, 400: api_schema.ErrorResponse,
                       404: api_schema.ErrorResponse, 409: api_schema.ErrorResponse,
                   })
    def post(self, request):
        adjustment = inventory.adjust_stock(
            operator=current_actor(request), **validate(serializers.StockAdjustmentSerializer, request.data),
        )
        return Response(asdict(adjustment), status=201)
