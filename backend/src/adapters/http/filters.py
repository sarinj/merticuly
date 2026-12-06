from rest_framework import serializers as fields

from ...models import ImplantPiece, ManufacturingOrder, Priority, Resource, Status
from ...application.query_filters import ORDERING_FIELDS
from ...domain.inventory import MOVEMENT_KINDS


class PageFilters(fields.Serializer):
    search = fields.CharField(max_length=100, required=False, allow_blank=True)
    step = fields.IntegerField(min_value=1, max_value=5, required=False)
    page = fields.IntegerField(min_value=1, default=1)
    page_size = fields.IntegerField(min_value=1, max_value=100, default=12)


class OrderFilters(PageFilters):
    status = fields.ChoiceField(choices=Status, required=False)
    implant_category = fields.CharField(max_length=20, required=False)
    priority = fields.ChoiceField(choices=Priority, required=False)
    ordering = fields.ChoiceField(choices=[*ORDERING_FIELDS, *(f"-{field}" for field in ORDERING_FIELDS)], required=False)


    def validate_implant_category(self, value):
        if not (ImplantPiece.objects.filter(code=value).exists() or ManufacturingOrder.objects.filter(implant_category=value).exists()):
            raise fields.ValidationError("Choose an existing implant category.")
        return value


class LedgerFilters(PageFilters):
    resource = fields.CharField(max_length=20, required=False)


    def validate_resource(self, value):
        if not Resource.objects.filter(code=value).exists():
            raise fields.ValidationError("Choose an existing material pool.")
        return value


class MovementFilters(LedgerFilters):
    activity = fields.ChoiceField(choices=MOVEMENT_KINDS, required=False)


def validate(serializer_class, data):
    serializer = serializer_class(data=data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data
