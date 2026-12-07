from decimal import Decimal

from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from ...models import MaterialTiming
from ...bootstrap import configuration, settings_commands
from .api_schema import Pool, Step
from .filters import validate
from .views import current_actor


class PieceFields(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    is_active = serializers.BooleanField()


class PoolFields(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    unit = serializers.ChoiceField(choices=["g", "units"])
    low_stock_threshold = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal(0))


class StationFields(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    step_sequence = serializers.IntegerField(min_value=1, max_value=5)
    is_down = serializers.BooleanField()


class RecipeRow(serializers.Serializer):
    resource_code = serializers.CharField(max_length=20)
    step_sequence = serializers.IntegerField(min_value=1, max_value=5)
    timing = serializers.ChoiceField(choices=MaterialTiming)
    baseline_quantity = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))


class RecipeFields(serializers.Serializer):
    revision = serializers.IntegerField(min_value=1)
    rows = RecipeRow(many=True)


class PieceDetail(PieceFields):
    code = serializers.CharField()
    revision = serializers.IntegerField()
    recipe = RecipeRow(many=True)


class StationDetail(StationFields):
    id = serializers.IntegerField()
    assignment = inline_serializer("StationAssignment", {
        "order_code": serializers.CharField(), "held": serializers.BooleanField(),
    }, allow_null=True)


class Configuration(serializers.Serializer):
    pieces = PieceDetail(many=True)
    pools = Pool(many=True)
    stations = StationDetail(many=True)
    steps = Step(many=True)


class SettingsView(APIView):
    @extend_schema(tags=["Settings"], responses=Configuration)
    def get(self, request):
        return Response(configuration())


class CodeResult(serializers.Serializer):
    code = serializers.CharField()


class StationResult(serializers.Serializer):
    id = serializers.IntegerField()


@extend_schema(tags=["Settings"], responses=CodeResult)
class CreateRecord(APIView):
    def post(self, request):
        current_actor(request)
        return Response(self.save_record(validate(self.serializer_class, request.data)), status=201)


@extend_schema(tags=["Settings"])
class EditRecord(APIView):
    @extend_schema(responses=CodeResult)
    def patch(self, request, key):
        current_actor(request)
        return Response(self.save_record(validate(self.serializer_class, request.data), key))

    @extend_schema(responses={204: None})
    def delete(self, request, key):
        current_actor(request)
        self.remove_record(key)
        return Response(status=204)


class CreatePiece(CreateRecord):
    serializer_class = PieceFields
    save_record = staticmethod(settings_commands.save_piece)


class EditPiece(EditRecord):
    serializer_class = PieceFields
    save_record = staticmethod(settings_commands.save_piece)
    remove_record = staticmethod(settings_commands.delete_piece)


class EditRecipe(APIView):
    @extend_schema(tags=["Settings"], request=RecipeFields, responses=inline_serializer(
        "RecipeRevision", {"revision": serializers.IntegerField()}))
    def patch(self, request, key):
        current_actor(request)
        return Response(settings_commands.save_recipe(key, **validate(RecipeFields, request.data)))


@extend_schema(responses=StationResult)
class CreateStation(CreateRecord):
    serializer_class = StationFields
    save_record = staticmethod(settings_commands.save_station)


@extend_schema(methods=["PATCH"], responses=StationResult)
class EditStation(EditRecord):
    serializer_class = StationFields
    save_record = staticmethod(settings_commands.save_station)
    remove_record = staticmethod(settings_commands.delete_station)


class CreatePool(CreateRecord):
    serializer_class = PoolFields
    save_record = staticmethod(settings_commands.save_pool)


class EditPool(EditRecord):
    serializer_class = PoolFields
    save_record = staticmethod(settings_commands.save_pool)
    remove_record = staticmethod(settings_commands.delete_pool)
