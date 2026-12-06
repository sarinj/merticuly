from decimal import Decimal

from rest_framework import serializers

from ...models import AdjustmentReason, Implant, Priority, ResourceCode


class CreateOrderSerializer(serializers.Serializer):
    case_reference = serializers.RegexField(r"\ACASE-TH-[0-9]{4}\Z", max_length=12)
    hospital_code = serializers.CharField(min_length=3, max_length=24)
    implant_category = serializers.ChoiceField(choices=Implant)
    target_delivery_date = serializers.DateField()
    priority = serializers.ChoiceField(choices=Priority)


class StartStepSerializer(serializers.Serializer):
    station_code = serializers.CharField(max_length=40)


class ConsumptionSerializer(serializers.Serializer):
    lot_number = serializers.CharField(max_length=64, required=False)
    resource_code = serializers.ChoiceField(choices=ResourceCode)
    actual_quantity = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0"),
        help_text="Enter grams to two decimal places, or whole units for packs and kits. Dispatch requires at least one UDI kit.",
    )


class CompleteStepSerializer(serializers.Serializer):
    consumptions = ConsumptionSerializer(many=True, allow_empty=True)
    qa_verified = serializers.BooleanField()

    def validate_qa_verified(self, value):
        if self.initial_data.get("qa_verified") is not True:
            raise serializers.ValidationError("Step verification is required.")
        return value


class HoldSerializer(serializers.Serializer):
    hold_reason = serializers.CharField(min_length=5, max_length=240)


class ResolveHoldSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["RESUME", "REWORK"])
    target_step_sequence = serializers.IntegerField(min_value=1, max_value=4, required=False)
    rework_note = serializers.CharField(min_length=5, max_length=500, required=False)

    def validate(self, data):
        if data["action"] == "REWORK":
            missing = {key: "This field is required for rework." for key in
                       ("target_step_sequence", "rework_note") if key not in data}
            if missing:
                raise serializers.ValidationError(missing)
        return data


class ReplenishSerializer(serializers.Serializer):
    resource_code = serializers.ChoiceField(choices=ResourceCode)
    quantity_added = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal(".01"))
    lot_number = serializers.CharField(min_length=4, max_length=64)
    receiving_note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class StockAdjustmentSerializer(serializers.Serializer):
    resource_code = serializers.ChoiceField(choices=ResourceCode)
    lot_number = serializers.CharField(max_length=64)
    expected_unreserved = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    new_unreserved = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    reason = serializers.ChoiceField(choices=AdjustmentReason)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
