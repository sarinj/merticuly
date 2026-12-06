from decimal import Decimal

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from src.models import ManufacturingOrder
from test.support import PEEK, TI, UDI, intake, pool


pytestmark = pytest.mark.usefixtures("seeded")
SETTINGS = "/api/v1/settings/"
ORDERS = "/api/v1/orders/"


def start_cad(client, order_path):
    stations = client.get(order_path).data["stations"]
    free = next(row["code"] for row in stations if not row["occupied"] and not row["is_down"])
    return client.post(order_path + "start-step/", {"station_code": free}, format="json")


def test_changing_and_deleting_recipe_preserves_orders_through_their_next_step():
    client = APIClient()
    piece = next(item for item in client.get(SETTINGS).data["pieces"] if item["code"] == "CRANIAL_TI")
    old = client.post(ORDERS, intake(), format="json").data
    rows = piece["recipe"]
    powder = next(row for row in rows if row["resource_code"] == TI)
    powder["baseline_quantity"] = "37.50"
    path = f"{SETTINGS}pieces/CRANIAL_TI/"
    payload = {"revision": piece["revision"], "rows": rows}
    assert client.patch(path + "recipe/", payload, format="json").status_code == 200
    assert client.patch(path + "recipe/", payload, format="json").status_code == 409
    new = client.post(ORDERS, intake("CASE-TH-4093"), format="json").data
    assert client.delete(path).status_code == 204
    for data, expected in [(old, 48), (new, 37.5)]:
        order_path = f"{ORDERS}{data['order_code']}/"
        assert start_cad(client, order_path).status_code == 200
        next_step = client.post(order_path + "complete-step/", {"consumptions": [], "qa_verified": True}, format="json")
        assert next_step.status_code == 200
        requirements = next_step.data["current_execution"]["requirements"]
        assert next(row["baseline_quantity"] for row in requirements if row["resource_code"] == TI) == expected
        assert next_step.data["implant_name"] == piece["name"]
    assert client.post(ORDERS, intake(), format="json").status_code == 400


def test_recipe_timing_and_return_to_queue_reconcile_the_actual_lots():
    client = APIClient()
    material = client.post(SETTINGS + "pools/", {"name": "Test consumable", "unit": "units", "low_stock_threshold": 2},
                           format="json").data["code"]
    piece = client.post(SETTINGS + "pieces/", {"name": "Test implant", "is_active": True}, format="json").data["code"]
    rows = [
        {"step_sequence": 1, "resource_code": PEEK, "baseline_quantity": "3.5", "timing": "START"},
        {"step_sequence": 1, "resource_code": material, "baseline_quantity": "2", "timing": "COMPLETE"},
        {"step_sequence": 5, "resource_code": UDI, "baseline_quantity": "1", "timing": "COMPLETE"},
    ]
    assert client.patch(f"{SETTINGS}pieces/{piece}/recipe/", {"revision": 1, "rows": rows}, format="json").status_code == 200
    order = client.post(ORDERS, {**intake(), "implant_category": piece}, format="json").data
    path = f"{ORDERS}{order['order_code']}/"
    before = pool(PEEK)
    started = start_cad(client, path)
    assert started.status_code == 200
    required = {row["resource_code"]: row for row in started.data["current_execution"]["requirements"]}
    assert required[material]["reserved_quantity"] is None and required[material]["timing"] == "COMPLETE"
    assert required[PEEK]["reserved_quantity"] == Decimal("3.5")
    assert pool(PEEK).reserved_quantity == before.reserved_quantity + Decimal("3.5")
    assert pool(PEEK).consumed_total == before.consumed_total
    assert pool(material).reserved_quantity == 0
    assert client.post(path + "return-to-queue/", {
        "execution_id": started.data["current_execution"]["id"], "work_not_started": True, "reason": "Wrong job",
    }, format="json").status_code == 200
    assert pool(PEEK).reserved_quantity == before.reserved_quantity
    assert start_cad(client, path).status_code == 200
    actuals = {"consumptions": [{"resource_code": PEEK, "actual_quantity": "3"},
                                 {"resource_code": material, "actual_quantity": 1}], "qa_verified": True}
    assert client.post(path + "complete-step/", actuals, format="json").status_code == 409
    assert pool(PEEK).consumed_total == before.consumed_total
    assert client.post("/api/v1/resources/replenish/", {"resource_code": material, "quantity_added": 2,
                       "lot_number": "DEFERRED-01"}, format="json").status_code == 201
    assert client.post(path + "complete-step/", actuals, format="json").status_code == 200
    assert pool(PEEK).consumed_total == before.consumed_total + 3
    assert pool(PEEK).reserved_quantity == before.reserved_quantity
    assert pool(material).unreserved_available == 1
    logs = ManufacturingOrder.objects.get(order_code=order["order_code"]).consumption_logs
    assert logs.get(resource__code=material).lot_number_snapshot == "DEFERRED-01"


def test_station_capacity_and_maintenance_follow_actual_assignments():
    client = APIClient()
    state = client.get(SETTINGS).data
    busy = next(station for station in state["stations"] if station["assignment"] and station["assignment"]["held"])
    url = f"{SETTINGS}stations/{busy['id']}/"
    assert client.patch(url, {**busy, "is_down": True}, format="json").status_code == 409
    assert client.delete(url).status_code == 409
    added = {"code": "Extra CAD", "step_sequence": 1, "is_down": False}
    station = client.post(SETTINGS + "stations/", added, format="json")
    assert station.status_code == 201
    assert client.post(SETTINGS + "stations/", added, format="json").status_code == 400
    url = f"{SETTINGS}stations/{station.data['id']}/"
    assert client.get(SETTINGS).data["steps"][0]["max_concurrent_capacity"] == 4
    assert client.patch(url, {**added, "step_sequence": 2, "is_down": True}, format="json").status_code == 200
    steps = client.get(SETTINGS).data["steps"]
    assert [step["max_concurrent_capacity"] for step in steps[:2]] == [3, 3]
    assert client.delete(url).status_code == 204
    free = next(station for station in state["stations"] if not station["assignment"])
    assert client.delete(f"{SETTINGS}stations/{free['id']}/").status_code == 204
    call_command("seed_demo_data", verbosity=0)
    assert all(station["code"] != free["code"] for station in client.get(SETTINGS).data["stations"])


def test_pool_thresholds_and_history_guards():
    client = APIClient()
    url = f"{SETTINGS}pools/{TI}/"
    values = {"name": "Titanium powder", "unit": "g", "low_stock_threshold": 45}
    assert client.patch(url, values, format="json").status_code == 200
    pools = client.get("/api/v1/resources/analytics/").data["resource_pools"]
    assert not next(item for item in pools if item["code"] == TI)["low_stock"]
    assert client.patch(url, {**values, "unit": "units"}, format="json").status_code == 409
    assert client.delete(url).status_code == 409
    added = client.post(SETTINGS + "pools/", {"name": "Spare pack", "unit": "units", "low_stock_threshold": 1}, format="json")
    assert added.status_code == 201
    spare = f"{SETTINGS}pools/{added.data['code']}/"
    assert client.patch(spare, {**values, "unit": "units", "low_stock_threshold": "1.5"}, format="json").status_code == 400
    assert client.delete(spare).status_code == 204


def test_long_material_names_fit_the_audit_trail():
    client = APIClient()
    piece = client.post(SETTINGS + "pieces/", {"name": "Large recipe", "is_active": True}, format="json").data["code"]
    rows = [{"step_sequence": 5, "resource_code": UDI, "baseline_quantity": 1, "timing": "COMPLETE"}]
    actuals = []
    for i in range(3):
        code = client.post(SETTINGS + "pools/", {"name": f"{i} " + "A" * 78, "unit": "g",
                                                 "low_stock_threshold": 0}, format="json").data["code"]
        assert client.post("/api/v1/resources/replenish/", {"resource_code": code, "lot_number": f"LOT-{i}",
                           "quantity_added": 1}, format="json").status_code == 201
        rows.append({"step_sequence": 1, "resource_code": code, "baseline_quantity": 1, "timing": "START"})
        actuals.append({"resource_code": code, "actual_quantity": 1})
    assert client.patch(f"{SETTINGS}pieces/{piece}/recipe/", {"revision": 1, "rows": rows}, format="json").status_code == 200
    created = client.post(ORDERS, {**intake(), "implant_category": piece}, format="json")
    path = f"{ORDERS}{created.data['order_code']}/"
    assert start_cad(client, path).status_code == 200
    advanced = client.post(path + "complete-step/", {"qa_verified": True, "consumptions": actuals}, format="json")
    assert advanced.status_code == 200
    assert len(advanced.data["audit_events"][-1]["resource_summary_badge"]) > 240


def test_step_with_no_stations_remains_visible_as_blocked():
    client = APIClient()
    stations = [s for s in client.get(SETTINGS).data["stations"] if s["step_sequence"] == 1]
    for station in stations:
        if station["assignment"]:
            path = f"{ORDERS}{station['assignment']['order_code']}/"
            execution = client.get(path).data["current_execution"]["id"]
            assert client.post(path + "return-to-queue/", {"execution_id": execution, "reason": "Release station",
                               "work_not_started": True}, format="json").status_code == 200
        assert client.delete(f"{SETTINGS}stations/{station['id']}/").status_code == 204
    step = client.get("/api/v1/pipeline/").data["steps"][0]
    assert step["max_concurrent_capacity"] == 0 and step["is_bottleneck"]
