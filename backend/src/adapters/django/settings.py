from contextlib import contextmanager
from uuid import uuid4

from django.db import transaction
from django.db.models import Prefetch

from ...application.settings import PieceFields
from ...domain.errors import InvalidFields
from ...domain.settings import PoolDefinition, RecipeRow, StationDefinition
from ...models import (
    OCCUPIED, ImplantPiece, ManufacturingOrder, OrderStepExecution, Resource,
    ResourceCategory, Station, Status, StepMaterialRequirement, WorkingStep,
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


class DjangoSettingsSession:
    def __init__(self):
        self.pool = None

    def save_piece(self, values: PieceFields, key: str | None) -> str:
        piece = (get_row(ImplantPiece.objects.select_for_update(), code=key) if key
                 else ImplantPiece(code=f"IMP-{uuid4().hex[:16]}"))
        piece.name = values["name"]
        piece.is_active = values["is_active"]
        piece.save()
        return piece.code

    def delete_piece(self, key: str):
        get_row(ImplantPiece.objects.select_for_update(), code=key).delete()

    def lock_piece(self, key: str) -> int:
        self.piece = get_row(ImplantPiece.objects.select_for_update(), code=key)
        return self.piece.revision

    def recipe_catalog(self, codes: set[str]) -> tuple[set[int], dict[str, str]]:
        self.steps = WorkingStep.objects.in_bulk(field_name="sequence_number")
        self.pools = {pool.code: pool for pool in Resource.objects.select_for_update().filter(code__in=codes).order_by("pk")}
        return set(self.steps), {code: pool.unit for code, pool in self.pools.items()}

    def replace_recipe(self, rows: list[RecipeRow]) -> int:
        self.piece.requirements.all().delete()
        StepMaterialRequirement.objects.bulk_create([
            StepMaterialRequirement(implant=self.piece, step=self.steps[row["step_sequence"]],
                                    resource=self.pools[row["resource_code"]], baseline_quantity=row["baseline_quantity"],
                                    timing=row["timing"]) for row in rows
        ])
        self.piece.revision += 1
        self.piece.save(update_fields=["revision"])
        return self.piece.revision

    def lock_pool(self, key: str) -> str:
        self.pool = get_row(Resource.objects.select_for_update(), code=key)
        return self.pool.unit

    def pool_in_use(self) -> bool:
        pool = self.pool
        return (bool(pool.total_stock) or pool.lots.exists() or pool.stepmaterialrequirement_set.exists()
                or ManufacturingOrder.objects.filter(recipe_snapshot__contains=[{"resource_code": pool.code}]).exists())

    def save_pool(self, values: PoolDefinition) -> str:
        pool = self.pool or Resource(code=f"MAT-{uuid4().hex[:16]}", total_stock=0)
        if pool.unit != values["unit"]:
            pool.category = ResourceCategory.RAW_BIOMATERIAL if values["unit"] == "g" else ResourceCategory.STERILE_CONSUMABLE
        pool.name, pool.unit, pool.low_stock_threshold = values["name"], values["unit"], values["low_stock_threshold"]
        pool.save()
        return pool.code

    def delete_pool(self):
        self.pool.delete()

    def lock_station(self, key: int | None) -> StationDefinition | None:
        # Starting work locks the step first. A station move takes both step locks in sequence order.
        self.steps = {step.sequence_number: step for step in WorkingStep.objects.select_for_update(no_key=True).order_by("sequence_number")}
        self.station = get_row(Station.objects.select_for_update(), pk=key) if key else Station()
        if key and OrderStepExecution.objects.filter(
            step_id=self.station.step_id, station_code=self.station.code, status__in=OCCUPIED,
        ).exists():
            return StationDefinition(code=self.station.code, step_sequence=self.station.step.sequence_number,
                                     is_down=self.station.is_down)
        return None

    def update_capacity(self, step):
        step.station_codes = list(step.stations.values_list("code", flat=True))
        step.max_concurrent_capacity = len(step.station_codes)
        step.save(update_fields=["station_codes", "max_concurrent_capacity"])

    def save_station(self, values: StationDefinition) -> int:
        step = self.steps.get(values["step_sequence"])
        if step is None:
            raise InvalidFields({"step_sequence": "Select a working step."})
        station = self.station
        if step.stations.filter(code=values["code"]).exclude(pk=station.pk).exists():
            raise InvalidFields({"code": "This station ID already exists in the selected step."})
        previous = station.step if station.step_id else None
        station.step, station.code, station.is_down = step, values["code"], values["is_down"]
        station.save()
        self.update_capacity(step)
        if previous and previous.pk != step.pk:
            self.update_capacity(previous)
        return station.pk

    def delete_station(self):
        step = self.station.step
        self.station.delete()
        self.update_capacity(step)


@contextmanager
def settings_transaction():
    with transaction.atomic():
        yield DjangoSettingsSession()
