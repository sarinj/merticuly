from collections.abc import Callable
from contextlib import AbstractContextManager
from typing import Protocol, TypedDict

from ..domain.settings import (
    PoolDefinition, RecipeRow, StationDefinition, require_current_revision, require_station_change,
    require_unused_pool, require_whole_units, validate_recipe,
)


class PieceFields(TypedDict):
    name: str
    is_active: bool


class SettingsSession(Protocol):
    def save_piece(self, values: PieceFields, key: str | None) -> str: ...
    def delete_piece(self, key: str) -> None: ...
    def lock_piece(self, key: str) -> int: ...
    def recipe_catalog(self, codes: set[str]) -> tuple[set[int], dict[str, str]]: ...
    def replace_recipe(self, rows: list[RecipeRow]) -> int: ...
    def lock_pool(self, key: str) -> str: ...
    def pool_in_use(self) -> bool: ...
    def save_pool(self, values: PoolDefinition) -> str: ...
    def delete_pool(self) -> None: ...
    def lock_station(self, key: int | None) -> StationDefinition | None: ...
    def save_station(self, values: StationDefinition) -> int: ...
    def delete_station(self) -> None: ...


class SettingsCommands:
    def __init__(self, transaction: Callable[[], AbstractContextManager[SettingsSession]]):
        self.transaction = transaction

    def save_piece(self, values: PieceFields, key: str | None = None):
        with self.transaction() as session:
            return {"code": session.save_piece(values, key)}

    def delete_piece(self, key: str):
        with self.transaction() as session:
            session.delete_piece(key)

    def save_recipe(self, key: str, revision: int, rows: list[RecipeRow]):
        with self.transaction() as session:
            require_current_revision(revision, session.lock_piece(key))
            steps, units = session.recipe_catalog({row["resource_code"] for row in rows})
            validate_recipe(rows, steps, units)
            return {"revision": session.replace_recipe(rows)}

    def save_pool(self, values: PoolDefinition, key: str | None = None):
        require_whole_units(values["unit"], values["low_stock_threshold"], "low_stock_threshold")
        with self.transaction() as session:
            if key and session.lock_pool(key) != values["unit"]:
                require_unused_pool(key, session.pool_in_use())
            return {"code": session.save_pool(values)}

    def delete_pool(self, key: str):
        with self.transaction() as session:
            session.lock_pool(key)
            require_unused_pool(key, session.pool_in_use())
            session.delete_pool()

    def save_station(self, values: StationDefinition, key: int | None = None):
        with self.transaction() as session:
            require_station_change(session.lock_station(key), values)
            return {"id": session.save_station(values)}

    def delete_station(self, key: int):
        with self.transaction() as session:
            require_station_change(session.lock_station(key), None)
            session.delete_station()
