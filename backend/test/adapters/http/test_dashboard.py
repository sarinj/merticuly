from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from src.models import ManufacturingOrder, Priority, Status
from test.support import PEEK, TI, UDI, intake, order


pytestmark = pytest.mark.usefixtures("seeded")
SUMMARY = "/api/v1/dashboard/summary/"


def test_urgent_cases_use_delivery_dates_and_count_each_hospital_case_once():
    client = APIClient()
    today = timezone.localdate()
    case = order(84)
    assert client.get(SUMMARY).data["urgent_case_count"] == 2
    duplicate = {**intake(case.case_reference), "hospital_code": case.hospital_code}
    assert client.post("/api/v1/orders/", duplicate, format="json").status_code == 201
    assert client.get(SUMMARY).data["urgent_case_count"] == 2
    assert client.post("/api/v1/orders/", {**duplicate, "hospital_code": "BH-NEURO-02"}, format="json").status_code == 201
    assert client.get(SUMMARY).data["urgent_case_count"] == 3

    ManufacturingOrder.objects.filter(pk=order(85).pk).update(target_delivery_date=today + timedelta(days=2))
    ManufacturingOrder.objects.filter(pk=order(83).pk).update(target_delivery_date=today - timedelta(days=1))
    ManufacturingOrder.objects.filter(status=Status.DISPATCHED).update(priority=Priority.URGENT, target_delivery_date=today)
    assert client.get(SUMMARY).data["urgent_case_count"] == 2


def test_dashboard_counts_blocked_orders_and_uses_qc_verification_for_dispatches():
    client = APIClient()
    summary = client.get(SUMMARY).data
    assert (summary["hold_count"], summary["stock_locked_count"]) == (1, 1)
    assert summary["qc_passed_count"] == summary["dispatched_count"] == 3

    assert client.post("/api/v1/resources/replenish/", {
        "resource_code": TI, "quantity_added": 3, "lot_number": "DASHBOARD-RELEASE",
    }, format="json").status_code == 201
    order(74).step_executions.filter(step__code="qc-inspection").update(qa_verified=False)
    summary = client.get(SUMMARY).data
    assert (summary["hold_count"], summary["stock_locked_count"]) == (1, 0)
    assert (summary["qc_passed_count"], summary["dispatched_count"]) == (2, 3)


def test_multiple_material_shortages_block_one_order():
    client = APIClient()
    pieces = "/api/v1/settings/pieces/"
    piece = client.post(pieces, {"name": "Test implant", "is_active": True}, format="json").data
    rows = [
        {"step_sequence": 1, "resource_code": code, "baseline_quantity": 1000, "timing": "START"}
        for code in (TI, PEEK)
    ] + [{"step_sequence": 5, "resource_code": UDI, "baseline_quantity": 1, "timing": "COMPLETE"}]
    assert client.patch(f"{pieces}{piece['code']}/recipe/", {"revision": 1, "rows": rows}, format="json").status_code == 200
    before = client.get(SUMMARY).data["stock_locked_count"]
    created = client.post("/api/v1/orders/", {**intake(), "implant_category": piece["code"]}, format="json")
    assert created.status_code == 201
    assert client.get(SUMMARY).data["stock_locked_count"] == before + 1
