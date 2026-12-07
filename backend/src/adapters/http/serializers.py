from decimal import Decimal

from rest_framework import serializers

from ...models import AdjustmentReason, Priority, Resource


class ResourceCodeField(serializers.CharField):
    def to_internal_value(self, value):
        code = super().to_internal_value(value)
        if not Resource.objects.filter(code=code).exists():
            raise serializers.ValidationError("Select an existing material pool.")
        return code


class CreateOrderSerializer(serializers.Serializer):
    case_reference = serializers.CharField()
    hospital_code = serializers.CharField()
    implant_category = serializers.CharField(max_length=20)
    target_delivery_date = serializers.DateField()
    priority = serializers.ChoiceField(choices=Priority)


class StepActionSerializer(serializers.Serializer):
    execution_id = serializers.IntegerField(min_value=1, required=False,
                                           help_text="Current step attempt ID. A changed attempt returns 409.")


class StartStepSerializer(StepActionSerializer):
    station_code = serializers.CharField(max_length=40)


class ReturnToQueueSerializer(StepActionSerializer):
    execution_id = serializers.IntegerField(min_value=1)
    reason = serializers.CharField(max_length=240)
    work_not_started = serializers.BooleanField(help_text="Confirm that work on this step has not begun.")

    def validate_reason(self, value):
        if not isinstance(self.initial_data.get("reason"), str):
            raise serializers.ValidationError("Enter a reason as text.")
        return value

    def validate_work_not_started(self, value):
        if self.initial_data.get("work_not_started") is not True:
            raise serializers.ValidationError("Confirm that work on this step has not begun.")
        return value


class ConsumptionSerializer(serializers.Serializer):
    lot_number = serializers.CharField(max_length=64, required=False)
    resource_code = ResourceCodeField()
    actual_quantity = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=Decimal("0"),
        help_text="Enter grams to two decimal places, or whole units for packs and kits. Dispatch requires at least one UDI kit.",
    )


class CompleteStepSerializer(StepActionSerializer):
    consumptions = ConsumptionSerializer(many=True, allow_empty=True)
    qa_verified = serializers.BooleanField()

    def validate_qa_verified(self, value):
        if self.initial_data.get("qa_verified") is not True:
            raise serializers.ValidationError("Step verification is required.")
        return value


class HoldSerializer(StepActionSerializer):
    hold_reason = serializers.CharField(min_length=5, max_length=240)


class ReworkConsumptionSerializer(ConsumptionSerializer):
    lot_number = serializers.CharField(max_length=64)
    actual_quantity = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"))


class ResolveHoldSerializer(StepActionSerializer):
    hold_id = serializers.IntegerField(min_value=1, help_text="The current_execution.hold_id the reviewer inspected.")
    action = serializers.ChoiceField(choices=["RESUME", "REWORK"])
    target_step_sequence = serializers.IntegerField(min_value=1, max_value=4, required=False)
    rework_note = serializers.CharField(min_length=5, max_length=500, required=False)
    consumptions = ReworkConsumptionSerializer(
        many=True, required=False,
        help_text="Required for REWORK. List the actual quantity used on the failed attempt from each lot, or [] for none.",
    )

    def validate(self, data):
        if data["action"] == "REWORK":
            missing = {key: "This field is required for rework." for key in
                       ("target_step_sequence", "rework_note", "consumptions") if key not in data}
            if missing:
                raise serializers.ValidationError(missing)
        elif "consumptions" in data:
            raise serializers.ValidationError({"consumptions": "Report material use only when sending a step to rework."})
        return data


class ReplenishSerializer(serializers.Serializer):
    resource_code = ResourceCodeField()
    quantity_added = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal(".01"))
    lot_number = serializers.CharField(min_length=4, max_length=64)
    receiving_note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class StockAdjustmentSerializer(serializers.Serializer):
    resource_code = ResourceCodeField()
    lot_number = serializers.CharField(max_length=64)
    expected_unreserved = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    new_unreserved = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    reason = serializers.ChoiceField(choices=AdjustmentReason)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
