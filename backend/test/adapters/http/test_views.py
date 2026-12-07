from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from src.bootstrap import inventory, orders
from src.domain.inventory import Consumption
from src.models import (
    Event, ExecutionStatus, ManufacturingOrder, MaterialConsumptionLog, Resource, ResourceReplenishmentLog,
    Station, Status, StockAdjustment,
)
from test.support import PACK, PEEK, TI, UDI, actor, finish, intake, latest_hold_id, order, pool, prepare_split_order


pytestmark = pytest.mark.usefixtures("seeded")


def test_create_enters_step_one_and_does_not_reserve():
    call = APIClient().post("/api/v1/orders/", intake(), format="json")
    assert call.status_code == 201, call.data
    created = ManufacturingOrder.objects.get(order_code=call.data["order_code"])
    assert created.status == Status.QUEUED
    assert created.current_step.sequence_number == 1
    assert created.step_executions.get().reserved_snapshot == {}
    assert created.audit_events.get().event_type == Event.ORDER_CREATED
    assert pool(TI).reserved_quantity == 90


@pytest.mark.parametrize(("reference", "hospital"), [
    ("รอบซ้าย / Demo #17 (rev. B)", "North Clinic / Research Team B"),
    ("a", "7"),
])
def test_create_order_preserves_free_text_identifiers(reference, hospital):
    client = APIClient()
    response = client.post("/api/v1/orders/", {
        **intake(), "case_reference": f"  {reference}  ", "hospital_code": f"  {hospital}  ",
    }, format="json")
    assert response.status_code == 201, response.data
    saved = client.get(f"/api/v1/orders/{response.data['order_code']}/").data
    assert (saved["case_reference"], saved["hospital_code"]) == (reference, hospital)


@pytest.mark.parametrize("identifiers", [
    {}, {"case_reference": "", "hospital_code": ""}, {"case_reference": "  ", "hospital_code": "\t "},
])
def test_create_order_requires_both_identifiers(identifiers):
    payload = intake()
    del payload["case_reference"], payload["hospital_code"]
    count = ManufacturingOrder.objects.count()
    response = APIClient().post("/api/v1/orders/", {**payload, **identifiers}, format="json")
    assert response.status_code == 400
    assert set(response.data["field_errors"]) == {"case_reference", "hospital_code"}
    assert ManufacturingOrder.objects.count() == count


def test_start_checks_capacity_then_stock_and_replenishment_unlocks():
    client = APIClient()
    queued = order(83)
    url = f"/api/v1/orders/{queued.order_code}/start-step/"
    payload = {"station_code": "EOS M290 #01", "operator_id": "OP-AM-12"}
    response = client.post(url, payload, format="json")
    assert response.status_code == 409
    assert response.data["code"] == "station_unavailable"

    held = order(82)
    orders.hold_order(held.order_code, "Check fixture alignment", actor("OP-QC-03"))
    assert client.post(url, payload, format="json").data["code"] == "station_unavailable"
    orders.resolve_hold(held.order_code, "REWORK", actor("OP-QC-03"), 1, "Revise fixation geometry",
                        hold_id=latest_hold_id(held), consumptions=[])
    inventory.replenish_stock(TI, Decimal("500"), "LOT-TI-26120B", actor("OP-INV-01"))
    assert client.post(url, payload, format="json").status_code == 200
    assert ResourceReplenishmentLog.objects.get(lot_number="LOT-TI-26120B").quantity_added == 500
    assert pool(TI).active_lot_number == "LOT-TI-26120B"


def test_deficit_returns_409_when_a_station_is_free():
    finish(order(82))
    queued = order(83)
    client = APIClient()
    url = f"/api/v1/orders/{queued.order_code}/start-step/"
    payload = {"station_code": "EOS M290 #01", "operator_id": "OP-AM-12"}
    response = client.post(url, payload, format="json")
    assert response.status_code == 409
    assert response.data["code"] == "stock_deficit"
    assert "3" in response.data["message"]
    pipeline = client.get("/api/v1/pipeline/").data
    assert pipeline["deficit_forecasts"][0]["order_code"] == queued.order_code
    assert pipeline["steps"][1]["available_stations"] == ["EOS M290 #01"]
    assert 2 in pipeline["bottleneck_alerts"]
    assert client.post("/api/v1/resources/replenish/", {
        "resource_code": TI, "quantity_added": "500", "lot_number": "LOT-TI-26120B", "operator_id": "OP-INV-01",
    }, format="json").status_code == 201
    assert client.get("/api/v1/pipeline/").data["deficit_forecasts"] == []
    assert client.post(url, payload, format="json").status_code == 200


def test_full_step_requires_urgent_or_overdue_queue_when_stock_is_sufficient():
    client = APIClient()
    queued = order(83)
    operator = actor("OP-AM-12")
    inventory.replenish_stock(TI, Decimal("3"), "LOT-TI-TEST", operator)
    assert 2 in client.get("/api/v1/pipeline/").data["bottleneck_alerts"]

    queued.priority = "STANDARD"
    queued.target_delivery_date = timezone.localdate()
    queued.save(update_fields=["priority", "target_delivery_date"])
    assert 2 not in client.get("/api/v1/pipeline/").data["bottleneck_alerts"]
    assert client.get("/api/v1/dashboard/summary/").data["steps"][1]["is_bottleneck"] is False

    queued.target_delivery_date -= timedelta(days=1)
    queued.save(update_fields=["target_delivery_date"])
    assert 2 in client.get("/api/v1/pipeline/").data["bottleneck_alerts"]


def test_zero_throughput_counts_down_and_held_stations_with_a_waiting_order():
    client = APIClient()
    operator = actor("OP-AM-12")
    queued = order(91)
    standby = Station.objects.get(code="CAD-WS-02")
    orders.hold_order(order(85).order_code, "Check design", operator)
    orders.hold_order(order(86).order_code, "Check dimensions", operator)
    assert 1 not in client.get("/api/v1/pipeline/").data["bottleneck_alerts"]

    standby.is_down = True
    standby.save(update_fields=["is_down"])
    Station.objects.filter(code="Optical Scan #02").update(is_down=True)
    pipeline = client.get("/api/v1/pipeline/").data
    assert 1 in pipeline["bottleneck_alerts"]
    assert 4 not in pipeline["bottleneck_alerts"]
    assert pipeline["steps"][0]["available_stations"] == []
    assert pipeline["steps"][0]["down_stations"] == ["CAD-WS-02"]
    detail = client.get(f"/api/v1/orders/{queued.order_code}/").data
    assert any(station["code"] == standby.code and station["is_down"] for station in detail["stations"])
    response = client.post(f"/api/v1/orders/{queued.order_code}/start-step/", {"station_code": standby.code})
    assert response.status_code == 409
    assert response.data["code"] == "station_unavailable"

    held = order(85)
    orders.resolve_hold(held.order_code, "RESUME", operator, hold_id=latest_hold_id(held))
    assert 1 not in client.get("/api/v1/pipeline/").data["bottleneck_alerts"]


def test_api_filters_and_validation_use_live_records():
    client = APIClient()
    assert client.get("/api/v1/dashboard/summary/").data["active_count"] == 9
    response = client.get("/api/v1/orders/", {"status": Status.DISPATCHED, "search": "UDI-2026-0073"})
    assert response.status_code == 200
    assert response.data["facets"]["all"] == 1
    assert response.data["results"][0]["order_code"] == "ORD-2026-073"
    response = client.get("/api/v1/orders/", {"ordering": "invalid"})
    assert response.status_code == 400
    assert response.data["code"] == "validation_error"
    assert "ordering" in response.data["field_errors"]


@pytest.mark.parametrize(("number", "completed_step"), [(85, 1), (81, 4)])
def test_material_free_step_requires_qa_and_writes_no_ledger(number, completed_step):
    current = order(number)
    if current.status == Status.ON_HOLD:
        orders.resolve_hold(current.order_code, "RESUME", actor("OP-QC-03"), hold_id=latest_hold_id(current))
    execution = current.step_executions.get(status=Status.IN_PROGRESS)
    assert execution.reserved_snapshot == {}
    before = list(Resource.objects.values_list("consumed_total", "reserved_quantity"))
    log_count = MaterialConsumptionLog.objects.count()
    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/complete-step/"
    payload = {"operator_id": "OP-QC-03", "qa_verified": True, "consumptions": []}
    assert client.post(url, {**payload, "qa_verified": False}, format="json").status_code == 400
    assert client.post(url, {**payload, "consumptions": [{"resource_code": TI, "actual_quantity": 0}]},
                       format="json").status_code == 400
    response = client.post(url, payload, format="json")
    assert response.status_code == 200, response.data
    assert response.data["current_step"]["sequence_number"] == completed_step + 1
    assert response.data["status"] == Status.QUEUED
    execution.refresh_from_db()
    assert execution.status == ExecutionStatus.COMPLETED and execution.qa_verified
    assert current.audit_events.get(event_type=Event.STEP_COMPLETED, step=execution.step).resource_summary_badge == ""
    assert list(Resource.objects.values_list("consumed_total", "reserved_quantity")) == before
    assert MaterialConsumptionLog.objects.count() == log_count


def test_material_step_requires_input_and_logs_the_selected_pack_lot():
    current = order(79)
    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/complete-step/"
    response = client.post(url, {"operator_id": "OP-ST-02", "qa_verified": True, "consumptions": []}, format="json")
    assert response.status_code == 400
    assert pool(PACK).reserved_quantity == 1
    inventory.replenish_stock(PACK, Decimal("4"), "LOT-SP-2604", actor("OP-INV-01"))
    orders.complete_step(current.order_code, [Consumption(PACK, Decimal(1), "LOT-SP-2604")], actor("OP-ST-02"), True)
    current.refresh_from_db()
    assert current.current_step.sequence_number == 4
    assert pool(PACK).consumed_total == 6
    assert pool(PACK).reserved_quantity == 0
    assert current.consumption_logs.get(resource__code=PACK).lot_number_snapshot == "LOT-SP-2604"


@pytest.mark.parametrize("code", [TI, PEEK, PACK, UDI])
def test_every_physical_stock_pool_can_be_replenished(code):
    previous = pool(code)
    response = APIClient().post("/api/v1/resources/replenish/", {
        "resource_code": code, "quantity_added": "5", "lot_number": "LOT-REPL-01", "operator_id": "OP-INV-01",
    }, format="json")
    assert response.status_code == 201
    resource = pool(code)
    assert resource.total_stock == previous.total_stock + 5
    assert resource.unreserved_available == previous.unreserved_available + 5
    assert resource.active_lot_number == "LOT-REPL-01"
    assert resource.replenishment_logs.get(lot_number="LOT-REPL-01").quantity_added == 5


def test_breakdown_reports_materials_without_merging_titanium_and_peek():
    rows = APIClient().get("/api/v1/resources/analytics/").data["step_breakdown"]
    assert rows[0]["material"] == [] and rows[3]["material"] == []
    assert [(row["resource_code"], row["consumed"], row["reserved_count"]) for row in rows[1]["material"]] == [
        (TI, 150, 2), (PEEK, 76, 0),
    ]
    assert rows[2]["material"][0]["reserved"] == 1


def test_split_lot_deduction_reconciles_stock_and_writes_two_ledger_entries():
    current = prepare_split_order()
    execution = current.step_executions.get(status=Status.IN_PROGRESS)
    assert {key: Decimal(amount) for key, amount in execution.reserved_lots[TI].items()} == {
        "LOT-TI-26119A": 20, "LOT-TI-SPLIT": 28,
    }
    url = f"/api/v1/orders/{current.order_code}/complete-step/"
    client = APIClient()
    matches = client.get("/api/v1/orders/", {"search": "LOT-TI-SPLIT"}).data["results"]
    assert [item["order_code"] for item in matches] == [current.order_code]
    common = {"operator_id": "OP-AM-12", "qa_verified": True}
    one = {"resource_code": TI, "lot_number": "LOT-TI-26119A", "actual_quantity": "20"}
    two = {"resource_code": TI, "lot_number": "LOT-TI-SPLIT", "actual_quantity": "30"}
    insufficient = client.post(url, {**common, "consumptions": [{**two, "actual_quantity": "50"}]}, format="json")
    assert insufficient.status_code == 409
    assert client.post(url, {**common, "consumptions": [one, one]}, format="json").status_code == 400
    assert pool(TI).lots.get(lot_number="LOT-TI-SPLIT").reserved_quantity == 28
    assert not current.consumption_logs.exists()

    response = client.post(url, {**common, "consumptions": [one, two]}, format="json")
    assert response.status_code == 200, response.data
    assert response.data["current_step"]["sequence_number"] == 3
    timeline = {event["event_type"]: event for event in response.data["audit_events"] if event["step"]["sequence_number"] == 2}
    started = timeline[Event.STEP_STARTED]
    completed = timeline[Event.STEP_COMPLETED]
    assert started["station_code"] == completed["station_code"] == "EOS M290 #01"
    assert {lot["lot_number"]: lot["quantity"] for lot in started["lots"]} == {
        "LOT-TI-26119A": 20, "LOT-TI-SPLIT": 28,
    }
    assert {lot["lot_number"]: lot["quantity"] for lot in completed["lots"]} == {
        "LOT-TI-26119A": 20, "LOT-TI-SPLIT": 30,
    }
    assert dict(current.consumption_logs.values_list("lot_number_snapshot", "quantity_consumed")) == {
        "LOT-TI-26119A": 20, "LOT-TI-SPLIT": 30,
    }
    assert pool(TI).unreserved_available == 0
    assert pool(TI).lots.get(lot_number="LOT-TI-SPLIT").unreserved_available == 0
    for number, index in (("LOT-TI-26119A", 1), ("LOT-TI-SPLIT", 2)):
        entries = client.get("/api/v1/resources/ledger/", {"search": number, "page_size": 1}).data["results"]
        assert len(entries) == 1 and entries[0]["order_code"] == current.order_code
        assert (entries[0]["split_index"], entries[0]["split_count"]) == (index, 2)
    assert entries[0]["lot_closed"] is True


def test_inventory_breakdown_keeps_closed_lot_and_active_lot_separate():
    response = APIClient().get("/api/v1/resources/analytics/")
    ti = next(pool for pool in response.data["resource_pools"] if pool["code"] == TI)
    assert ti["reserved_count"] == 2
    active, closed = ti["lots"]
    assert (active["lot_number"], active["consumed_total"], active["unreserved_available"]) == (
        "LOT-TI-26119A", 45, 45,
    )
    assert (closed["lot_number"], closed["consumed_total"], closed["closed"]) == ("LOT-TI-26118C", 105, True)


def test_operator_directory_and_selected_user_attribution():
    client = APIClient()
    directory = client.get("/api/v1/operators/").data
    default = directory["default"]
    assert default["name"] == "Somchai Charoen"
    switched = next(user for user in directory["operators"] if user["id"] != default["id"])
    response = client.post("/api/v1/orders/", intake(), format="json", HTTP_X_OPERATOR_ID=str(switched["id"]))
    assert response.status_code == 201
    assert response.data["audit_events"][-1]["operator_name"] == switched["name"]
    current = order(91)
    endpoint = f"/api/v1/orders/{current.order_code}/start-step/"
    payload = {"station_code": "CAD-WS-02", "operator_id": "OP-OTHER-01"}
    assert client.post(endpoint, payload, format="json", HTTP_X_OPERATOR_ID="999999").status_code == 400
    assert client.post(endpoint, payload, format="json").status_code == 200
    started = current.step_executions.get(status=Status.IN_PROGRESS)
    assert started.started_by_id == default["id"]


def test_adjustment_receipt_and_deduction_share_a_paginated_ledger():
    client = APIClient()
    anucha = actor("OP-AM-08")
    payload = {
        "resource_code": TI, "lot_number": "LOT-TI-26119A", "expected_unreserved": "45",
        "new_unreserved": "42.5", "reason": "CYCLE_COUNT", "note": "Inventory recount",
    }
    response = client.post("/api/v1/resources/adjust/", payload, format="json", HTTP_X_OPERATOR_ID=str(anucha.id))
    assert response.status_code == 201, response.data
    assert StockAdjustment.objects.get(note="Inventory recount").operator_id == anucha.id
    assert client.post("/api/v1/resources/adjust/", payload, format="json").status_code == 409
    titanium = pool(TI)
    assert (titanium.total_stock, titanium.unreserved_available, titanium.reserved_quantity, titanium.consumed_total) == (
        Decimal("282.5"), Decimal("42.5"), 90, 150,
    )
    bad = {**payload, "expected_unreserved": "42.5", "new_unreserved": "-1"}
    assert client.post("/api/v1/resources/adjust/", bad, format="json").status_code == 400
    assert client.post("/api/v1/resources/replenish/", {
        "resource_code": TI, "lot_number": "LOT-TI-RECEIPT", "quantity_added": "500",
        "receiving_note": "Incoming EOS batch",
    }, format="json").status_code == 201
    assert pool(TI).unreserved_available == Decimal("542.5")

    records = client.get("/api/v1/resources/movements/", {"resource": TI, "page_size": 4}).data
    assert records["count"] > 4
    assert [entry["kind"] for entry in records["results"]] == ["REPLENISHMENT", "ADJUSTMENT", "ADJUSTMENT", "CONSUMPTION"]
    received, adjustment, _, deduction = records["results"]
    assert (received["change"], received["ledger_note"], received["operator_name"]) == (
        500, "Incoming EOS batch", "Somchai Charoen",
    )
    assert (adjustment["change"], adjustment["operator_name"]) == (Decimal("-2.5"), "Anucha Prasert")
    assert deduction["change"] < 0
    filtered = client.get("/api/v1/resources/movements/", {"activity": "ADJUSTMENT", "search": "recount"}).data
    assert filtered["count"] == 1
