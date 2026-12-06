from decimal import Decimal
from typing import TypedDict

from .errors import Conflict, InvalidFields


class RecipeRow(TypedDict):
    step_sequence: int
    resource_code: str
    baseline_quantity: Decimal
    timing: str


class StationDefinition(TypedDict):
    code: str
    step_sequence: int
    is_down: bool


class PoolDefinition(TypedDict):
    name: str
    unit: str
    low_stock_threshold: Decimal


def require_whole_units(unit: str, amount: Decimal, field: str):
    if unit == "units" and amount != amount.to_integral_value():
        raise InvalidFields({field: "Enter a whole number of units."})


def validate_recipe(rows: list[RecipeRow], steps: set[int], units: dict[str, str]):
    seen = set()
    for row in rows:
        sequence, code = row["step_sequence"], row["resource_code"]
        if sequence not in steps or code not in units:
            raise InvalidFields({"rows": "Choose an existing step and material pool."})
        if (sequence, code) in seen:
            raise InvalidFields({"rows": "Choose each material only once per step."})
        if row["baseline_quantity"] <= 0:
            raise InvalidFields({"baseline_quantity": "Enter a positive quantity."})
        require_whole_units(units[code], row["baseline_quantity"], "baseline_quantity")
        seen.add((sequence, code))


def require_current_revision(expected: int, current: int):
    if current != expected:
        raise Conflict("Another operator saved this recipe. Reload the saved version before editing again.", code="stale_recipe")


def require_unused_pool(code: str, in_use: bool):
    if in_use or code == "UDI_KIT":
        raise Conflict("This pool is required by stock, recipes, order history or UDI dispatch.", code="pool_in_use")


def require_station_change(assigned: StationDefinition | None, requested: StationDefinition | None):
    if assigned is not None and assigned != requested:
        raise Conflict("Release the assigned order before changing this station.", code="station_unavailable")
