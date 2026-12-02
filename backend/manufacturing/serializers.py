from decimal import Decimal

from rest_framework import serializers

from .models import Implant, Priority, ResourceCode


class CreateOrderSerializer(serializers.Serializer):
    case_reference = serializers.RegexField(r"\ACASE-TH-[0-9]{4}\Z", max_length=12)
    hospital_code = serializers.CharField(min_length=3, max_length=24)
    implant_category = serializers.ChoiceField(choices=Implant)
    target_delivery_date = serializers.DateField()
    priority = serializers.ChoiceField(choices=Priority)


class OperatorSerializer(serializers.Serializer):
    operator_id = serializers.RegexField(r"\AOP-[A-Z]+-[0-9]{2}\Z", max_length=32)


class StartStepSerializer(OperatorSerializer):
    station_code = serializers.CharField(max_length=40)


class ConsumptionSerializer(serializers.Serializer):
    lot_number = serializers.CharField(max_length=64, required=False)
    resource_code = serializers.ChoiceField(choices=ResourceCode)
    actual_quantity = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))


class CompleteStepSerializer(OperatorSerializer):
    consumptions = ConsumptionSerializer(many=True, allow_empty=True)
    qa_verified = serializers.BooleanField()

    def validate_qa_verified(self, value):
        if self.initial_data.get("qa_verified") is not True:
            raise serializers.ValidationError("Step verification is required.")
        return value


class HoldSerializer(OperatorSerializer):
    hold_reason = serializers.CharField(min_length=5, max_length=240)


class ResolveHoldSerializer(OperatorSerializer):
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


class ReplenishSerializer(OperatorSerializer):
    resource_code = serializers.ChoiceField(choices=ResourceCode)
    quantity_added = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal(".01"))
    lot_number = serializers.CharField(min_length=4, max_length=64)
