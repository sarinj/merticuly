from decimal import Decimal

from ...models import StepMaterialRequirement


def recipe_rows(queryset):
    return [
        {"step_sequence": row.step.sequence_number, "resource_code": row.resource.code,
         "baseline_quantity": str(row.baseline_quantity), "timing": row.timing}
        for row in queryset
    ]


def current_requirements():
    return StepMaterialRequirement.objects.select_related("step", "resource").order_by("step__sequence_number", "pk")


def step_quantities(order, step, timing=None):
    return {
        row["resource_code"]: Decimal(row["baseline_quantity"])
        for row in order.recipe_snapshot if row["step_sequence"] == step.sequence_number
        and (timing is None or row["timing"] == timing)
    }
