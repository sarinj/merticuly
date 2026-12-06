from decimal import Decimal

import pytest

from src.domain.errors import Conflict
from src.domain.inventory import Consumption, Lot, Pool, Reservation, adjust_lot_count, consume_pool, reserve_pool


def test_count_correction_changes_only_physical_and_unreserved_balances():
    pool = Pool(Decimal(285), Decimal(150), Decimal(90), "TI_POWDER", "Titanium", "g",
                "RAW_BIOMATERIAL", Decimal(50), "new")
    lot = Lot(Decimal(180), Decimal(45), Decimal(90), "new")
    adjust_lot_count(pool, lot, expected=Decimal(45), counted=Decimal("42.5"))

    assert pool.unreserved_available == lot.unreserved_available == Decimal("42.5")
    assert pool.reserved_quantity == lot.reserved_quantity == Decimal(90)
    assert pool.consumed_total == Decimal(150)
    with pytest.raises(Conflict, match="balance changed"):
        adjust_lot_count(pool, lot, expected=Decimal(45), counted=Decimal(40))


def test_legacy_consumption_uses_own_reservations_before_unreserved_stock():
    pool = Pool(Decimal(65), Decimal(0), Decimal(50), "TI_POWDER", "Titanium", "g",
                "RAW_BIOMATERIAL", Decimal(5), "new")
    old = Lot(Decimal(15), Decimal(0), Decimal(5), "old")
    new = Lot(Decimal(50), Decimal(0), Decimal(45), "new")
    own = Reservation({pool.code: Decimal(40)}, {pool.code: {"new": Decimal(40)}})

    allocation = consume_pool(pool, [old, new], [Consumption(pool.code, Decimal(48))], own)

    assert allocation == {"new": Decimal(40), "old": Decimal(8)}
    assert pool.reserved_quantity == new.reserved_quantity + old.reserved_quantity == Decimal(10)
    assert pool.consumed_total == new.consumed_total + old.consumed_total == Decimal(48)
    assert pool.unreserved_available == new.unreserved_available + old.unreserved_available == Decimal(7)


def test_unit_reservation_skips_legacy_fractional_lot_remainder():
    pool = Pool(Decimal("2.5"), Decimal(0), Decimal(0), "UDI_KIT", "Kit", "units",
                "PACKAGING_KIT", Decimal(1), "new")
    old = Lot(Decimal("0.5"), Decimal(0), Decimal(0), "old")
    new = Lot(Decimal(2), Decimal(0), Decimal(0), "new")
    assert reserve_pool(pool, [old, new], Decimal(1)) == {"new": Decimal(1)}
