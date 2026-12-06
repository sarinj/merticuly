from decimal import Decimal
from uuid import uuid4

from django.db import transaction
from django.db.models import Prefetch

from ...domain.errors import Conflict, InvalidFields
from ...models import (
    OCCUPIED, ImplantPiece, ManufacturingOrder, OrderStepExecution, Resource,
    ResourceCategory, ResourceCode, Station, Status, StepMaterialRequirement, WorkingStep,
)
from .queries import pool_data, step_data
from .recipes import current_requirements, recipe_rows
from .records import get_row


def configuration():
    pieces = ImplantPiece.objects.prefetch_related(Prefetch("requirements", queryset=current_requirements()))
    assignments = {
        (row.step_id, row.station_code): {"order_code": row.order.order_code, "held": row.status == Status.ON_HOLD}
        for row in OrderStepExecution.objects.filter(status__in=OCCUPIED).select_related("order")
    }
    steps = list(WorkingStep.objects.prefetch_related("stations"))
    return {
        "pieces": [{"code": piece.code, "name": piece.name, "is_active": piece.is_active,
                    "revision": piece.revision, "recipe": recipe_rows(piece.requirements.all())} for piece in pieces],
        "steps": [step_data(step) for step in steps],
        "stations": [
            {"id": station.pk, "code": station.code, "step_sequence": step.sequence_number,
             "is_down": station.is_down, "assignment": assignments.get((step.pk, station.code))}
            for step in steps for station in step.stations.all()
        ],
        "pools": [pool_data(pool) for pool in Resource.objects.all()],
    }


def save_piece(values, key=None):
    with transaction.atomic():
        piece = (get_row(ImplantPiece.objects.select_for_update(), code=key) if key
                 else ImplantPiece(code=f"IMP-{uuid4().hex[:16]}"))
        piece.name = values["name"]
        piece.is_active = values["is_active"]
        piece.save()
        return {"code": piece.code}


@transaction.atomic
def delete_piece(key):
    get_row(ImplantPiece.objects.select_for_update(), code=key).delete()


@transaction.atomic
def save_recipe(key, revision, rows):
    piece = get_row(ImplantPiece.objects.select_for_update(), code=key)
    if piece.revision != revision:
        raise Conflict("Another operator saved this recipe. Reload the saved version before editing again.", code="stale_recipe")
    codes = {row["resource_code"] for row in rows}
    pools = Resource.objects.select_for_update().filter(code__in=codes).order_by("pk")
    by_code = {pool.code: pool for pool in pools}
    steps = {step.sequence_number: step for step in WorkingStep.objects.all()}
    seen = set()
    requirements = []
    for row in rows:
        code, sequence = row["resource_code"], row["step_sequence"]
        if (sequence, code) in seen:
            raise InvalidFields({"rows": "Choose each material only once per step."})
        if code not in by_code or sequence not in steps:
            raise InvalidFields({"rows": "Choose an existing step and material pool."})
        validate_quantity(by_code[code].unit, row["baseline_quantity"], "baseline_quantity")
        seen.add((sequence, code))
        requirements.append(StepMaterialRequirement(implant=piece, step=steps[sequence], resource=by_code[code],
                                                    baseline_quantity=row["baseline_quantity"], timing=row["timing"]))
    piece.requirements.all().delete()
    StepMaterialRequirement.objects.bulk_create(requirements)
    piece.revision += 1
    piece.save(update_fields=["revision"])
    return {"revision": piece.revision}


def validate_quantity(unit, quantity, field):
    if unit == "units" and quantity != quantity.to_integral_value():
        raise InvalidFields({field: "Enter a whole number of units."})


def pool_in_use(pool):
    return (bool(pool.total_stock) or pool.lots.exists() or pool.stepmaterialrequirement_set.exists()
            or ManufacturingOrder.objects.filter(recipe_snapshot__contains=[{"resource_code": pool.code}]).exists())


@transaction.atomic
def save_pool(values, key=None):
    pool = (get_row(Resource.objects.select_for_update(), code=key) if key
            else Resource(code=f"MAT-{uuid4().hex[:16]}", total_stock=Decimal(0)))
    unit = values["unit"]
    validate_quantity(unit, values["low_stock_threshold"], "low_stock_threshold")
    if key and pool.unit != unit and (pool.code == ResourceCode.UDI_KIT or pool_in_use(pool)):
        raise Conflict("This pool's unit is used by stock, recipes or order history.", code="pool_in_use")
    if not key or pool.unit != unit:
        pool.category = ResourceCategory.RAW_BIOMATERIAL if unit == "g" else ResourceCategory.STERILE_CONSUMABLE
    pool.name = values["name"]
    pool.unit = unit
    pool.low_stock_threshold = values["low_stock_threshold"]
    pool.save()
    return {"code": pool.code}


@transaction.atomic
def delete_pool(key):
    pool = get_row(Resource.objects.select_for_update(), code=key)
    if pool.code == ResourceCode.UDI_KIT or pool_in_use(pool):
        raise Conflict("This pool is required by stock, recipes, order history or UDI dispatch.", code="pool_in_use")
    pool.delete()


def change_station(values=None, key=None):
    # Starts lock their working step before reading station availability.
    with transaction.atomic():
        steps = {step.sequence_number: step for step in WorkingStep.objects.select_for_update(no_key=True).order_by("sequence_number")}
        station = get_row(Station.objects.select_for_update(), pk=key) if key else Station()
        old_step = station.step_id
        if key and OrderStepExecution.objects.filter(step_id=old_step, station_code=station.code, status__in=OCCUPIED).exists():
            if not values or (station.code, station.step.sequence_number, station.is_down) != (
                values["code"], values["step_sequence"], values["is_down"]
            ):
                raise Conflict("Release the assigned order before changing this station.", code="station_unavailable")
        affected = {old_step}
        if values is None:
            station.delete()
        else:
            step = steps.get(values["step_sequence"])
            if step is None:
                raise InvalidFields({"step_sequence": "Select a working step."})
            if step.stations.filter(code=values["code"]).exclude(pk=key).exists():
                raise InvalidFields({"code": "This station ID already exists in the selected step."})
            station.step, station.code, station.is_down = step, values["code"], values["is_down"]
            station.save()
            affected.add(step.pk)
        for step in steps.values():
            if step.pk in affected:
                step.station_codes = list(step.stations.values_list("code", flat=True))
                step.max_concurrent_capacity = len(step.station_codes)
                step.save(update_fields=["station_codes", "max_concurrent_capacity"])
        return {"id": station.pk}


def delete_station(key):
    change_station(key=key)
