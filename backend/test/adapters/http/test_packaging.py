from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from src.bootstrap import inventory, orders
from src.models import Status
from test.support import PACK, UDI, actor, finish, latest_hold_id, order, pool


pytestmark = pytest.mark.usefixtures("seeded")


def test_packaging_rejects_zero_and_fractional_kits_then_dispatches_once_with_a_whole_kit():
    client = APIClient()
    current = order(76)
    url = f"/api/v1/orders/{current.order_code}/complete-step/"
    kits = pool(UDI)
    lot = kits.lots.get()
    inventory.replenish_stock(UDI, Decimal(1), "SECOND-KIT-LOT", actor("OP-PKG-02"))
    existing_events = current.audit_events.count()
    execution = current.step_executions.get(status=Status.IN_PROGRESS)

    def complete(allocations):
        return client.post(url, {
            "qa_verified": True,
            "consumptions": [{"resource_code": UDI, "lot_number": number, "actual_quantity": value}
                             for number, value in allocations],
        }, format="json")

    for allocations in ([(lot.lot_number, 0)], [(lot.lot_number, "0.5"), ("SECOND-KIT-LOT", "0.5")]):
        rejected = complete(allocations)
        assert rejected.status_code == 400
        assert "consumptions" in rejected.data["field_errors"]
        current.refresh_from_db()
        execution.refresh_from_db()
        kits.refresh_from_db()
        lot.refresh_from_db()
        assert current.status == execution.status == Status.IN_PROGRESS
        assert current.udi_code is None and current.completed_at is None
        assert execution.completed_at is None and not execution.qa_verified
        assert (lot.reserved_quantity, lot.consumed_total) == (1, 3)
        assert (kits.reserved_quantity, kits.consumed_total) == (1, 3)
        assert not execution.consumption_logs.exists()
        assert current.audit_events.count() == existing_events

    assert complete([(lot.lot_number, 1)]).status_code == 200
    assert complete([(lot.lot_number, 1)]).status_code == 409
    current.refresh_from_db()
    assert current.status == Status.DISPATCHED and current.udi_code
    assert execution.consumption_logs.get().quantity_consumed == 1
    summary = client.get("/api/v1/dashboard/summary/").data
    assert summary["dispatched_count"] == summary["udi_generated_count"] == 4
    assert summary["udi_verified_count"] == summary["udi_generated_count"]


def test_discrete_stock_receipts_and_counts_require_whole_units():
    client = APIClient()
    packs = pool(PACK)
    lot = packs.lots.get()
    receipt = client.post("/api/v1/resources/replenish/", {
        "resource_code": PACK, "lot_number": "HALF-PACK", "quantity_added": "0.5",
    }, format="json")
    assert receipt.status_code == 400 and "quantity_added" in receipt.data["field_errors"]
    assert not packs.lots.filter(lot_number="HALF-PACK").exists()

    adjustment = client.post("/api/v1/resources/adjust/", {
        "resource_code": PACK, "lot_number": lot.lot_number, "expected_unreserved": str(lot.unreserved_available),
        "new_unreserved": "2.5", "reason": "CYCLE_COUNT",
    }, format="json")
    assert adjustment.status_code == 400 and "new_unreserved" in adjustment.data["field_errors"]
    assert not lot.adjustments.exists()


def test_forecast_and_lot_options_count_whole_kits_per_lot_without_changing_accounting():
    kits = pool(UDI)
    held_lot = kits.lots.get()
    half = Decimal("0.5")
    held_lot.total_stock = held_lot.consumed_total + held_lot.reserved_quantity + half
    held_lot.save()
    kits.lots.create(lot_number="LEGACY-HALF", total_stock=half)
    kits.total_stock = held_lot.total_stock + half
    kits.save()
    queued = order(81)
    orders.resolve_hold(queued.order_code, "RESUME", actor("OP-QC-03"), hold_id=latest_hold_id(queued))
    finish(queued)

    client = APIClient()
    pools = client.get("/api/v1/resources/analytics/").data["resource_pools"]
    stock = next(row for row in pools if row["code"] == UDI)
    assert stock["unreserved_available"] == 1 and stock["allocatable_unreserved"] == 0
    assert [lot["unreserved_available"] for lot in stock["lots"]] == [half, half]
    deficits = client.get("/api/v1/pipeline/").data["deficit_forecasts"]
    assert any(row["order_code"] == queued.order_code and row["deficit"] == 1 for row in deficits)

    detail_url = f"/api/v1/orders/{queued.order_code}/"
    requirement, = client.get(detail_url).data["current_execution"]["requirements"]
    assert requirement["allocatable_unreserved"] == 0 and requirement["lot_options"] == []
    start = client.post(detail_url + "start-step/", {"station_code": "Pack Bay #01"}, format="json")
    assert start.status_code == 409 and start.data["code"] == "stock_deficit"
    active, = client.get("/api/v1/orders/ORD-2026-076/").data["current_execution"]["requirements"]
    assert [(lot["lot_number"], lot["deductible_quantity"]) for lot in active["lot_options"]] == [(held_lot.lot_number, 1)]
