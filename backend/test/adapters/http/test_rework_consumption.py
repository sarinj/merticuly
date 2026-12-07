from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from src.application.ports import Intake
from src.bootstrap import orders
from src.models import (
    Event, ExecutionStatus, Implant, ImplantPiece, ManufacturingOrder, MaterialTiming, Status, StepMaterialRequirement,
)
from test.support import PACK, TI, actor, finish, intake, order, pool, prepare_split_order


@pytest.fixture
def reviewer(seeded):
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.get(username="OP-QA-01"))
    return client


def hold_for_rework(current):
    orders.hold_order(current.order_code, "Printing failed during production", actor("OP-AM-12"))
    execution = current.step_executions.get(status=Status.ON_HOLD)
    decision = {
        "action": "REWORK", "execution_id": execution.pk,
        "hold_id": current.audit_events.filter(event_type=Event.ORDER_HELD).latest("pk").pk,
        "target_step_sequence": 1, "rework_note": "Revise the design and repeat the print",
    }
    return decision, f"/api/v1/orders/{current.order_code}/resolve-hold/"


def consumption(code, number, amount):
    return {"resource_code": code, "lot_number": number, "actual_quantity": amount}


def test_rework_posts_split_lot_use_to_failed_attempt_and_releases_remainder_once(reviewer):
    current = prepare_split_order()
    lot1, lot2 = "LOT-TI-26119A", "LOT-TI-SPLIT"
    before = pool(TI)
    decision, url = hold_for_rework(current)
    decision["consumptions"] = [consumption(TI, lot1, 10), consumption(TI, lot2, 12)]
    response = reviewer.post(url, decision, format="json")
    assert response.status_code == 200, response.data
    assert response.data["status"] == Status.QUEUED
    assert response.data["active_material_lot"] == ""
    assert reviewer.post(url, decision, format="json").status_code == 409

    execution = current.step_executions.get(pk=decision["execution_id"])
    assert execution.status == ExecutionStatus.REWORKED
    assert dict(execution.consumption_logs.values_list("lot_number_snapshot", "quantity_consumed")) == {lot1: 10, lot2: 12}
    assert set(execution.consumption_logs.values_list("operator__operator_code", flat=True)) == {"OP-QA-01"}
    updated = pool(TI)
    assert updated.consumed_total == before.consumed_total + 22
    assert updated.reserved_quantity == before.reserved_quantity - 48
    assert updated.unreserved_available == before.unreserved_available + 26
    assert updated.lots.get(lot_number=lot1).reserved_quantity == 48  # Other order's reservation.
    assert updated.lots.get(lot_number=lot2).reserved_quantity == 0
    event = response.data["audit_events"][-1]
    assert event["event_type"] == Event.SENT_TO_REWORK and event["station_code"] == execution.station_code
    assert {row["lot_number"]: row["quantity"] for row in event["lots"]} == {lot1: 10, lot2: 12}
    movements = reviewer.get("/api/v1/resources/movements/", {"search": current.order_code}).data["results"]
    assert {row["material_lot"]: row["change"] for row in movements} == {lot1: -10, lot2: -12}
    assert all("Rework" in row["activity_label"] and row["ledger_note"] == decision["rework_note"] for row in movements)


def test_rework_reconciles_completion_timed_stock_and_rolls_back_all_pools_on_shortage(reviewer):
    piece = ImplantPiece.objects.get(code=Implant.ORBITAL_TI)
    step = order(84).current_step
    StepMaterialRequirement.objects.create(
        implant=piece, step=step, resource=pool(PACK), timing=MaterialTiming.COMPLETE, baseline_quantity=1,
    )
    created = orders.create_order(Intake(**{**intake(), "implant_category": piece.code}))
    current = ManufacturingOrder.objects.get(order_code=created.order_code)
    worker = actor("OP-AM-12")
    orders.start_step(current.order_code, "CAD-WS-02", worker)
    finish(current)
    finish(order(82))
    orders.start_step(current.order_code, "EOS M290 #01", worker)
    decision, url = hold_for_rework(current)
    before_ti, before_pack = pool(TI), pool(PACK)
    ti_row = consumption(TI, before_ti.active_lot_number, "3.75")
    pack_row = consumption(PACK, before_pack.active_lot_number, 999)
    decision["consumptions"] = [ti_row, pack_row]
    assert reviewer.post(url, decision, format="json").status_code == 409
    assert pool(TI).consumed_total == before_ti.consumed_total
    assert pool(TI).reserved_quantity == before_ti.reserved_quantity
    assert pool(PACK).consumed_total == before_pack.consumed_total
    assert not current.consumption_logs.exists()
    assert current.step_executions.get(pk=decision["execution_id"]).status == Status.ON_HOLD

    pack_row["actual_quantity"] = 1
    assert reviewer.post(url, decision, format="json").status_code == 200
    assert pool(TI).consumed_total == before_ti.consumed_total + Decimal("3.75")
    assert pool(PACK).consumed_total == before_pack.consumed_total + 1
    assert pool(PACK).reserved_quantity == before_pack.reserved_quantity


def test_rework_requires_explicit_used_lots_or_confirmation_of_no_consumption(reviewer):
    current = order(84)
    decision, url = hold_for_rework(current)
    number = pool(TI).active_lot_number
    for invalid in (
        {}, {"consumptions": [{"resource_code": TI, "actual_quantity": 2}]},
        {"consumptions": [consumption(TI, number, 0)]},
        {"consumptions": [consumption(TI, number, 1)] * 2},
        {"consumptions": [consumption(PACK, pool(PACK).active_lot_number, 1)]},
    ):
        assert reviewer.post(url, {**decision, **invalid}, format="json").status_code == 400
    assert not current.consumption_logs.exists()
    assert reviewer.post(url, {**decision, "consumptions": []}, format="json").status_code == 200
    assert not current.consumption_logs.exists()
