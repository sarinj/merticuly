import pytest
from rest_framework.test import APIClient

from src.models import Event, ExecutionStatus, Status
from test.support import TI, actor, order, pool, prepare_split_order


pytestmark = pytest.mark.usefixtures("seeded")


def return_request(execution_id):
    return {"reason": "Selected the wrong order", "work_not_started": True, "execution_id": execution_id}


def test_return_releases_the_original_48g_across_both_lots_and_preserves_the_start():
    current = prepare_split_order()
    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/"
    before = client.get(url).data
    original = before["current_execution"]
    started = before["audit_events"][-1]
    assert started["event_type"] == Event.STEP_STARTED
    released = {"LOT-TI-26119A": 20, "LOT-TI-SPLIT": 28}
    assert {row["lot_number"]: row["quantity"] for row in started["lots"]} == released
    titanium = pool(TI)
    balances = {lot.lot_number: lot for lot in titanium.lots.all()}
    returning_operator = actor("OP-AM-08")
    request = return_request(original["id"])
    response = client.post(url + "return-to-queue/", request, format="json",
                           HTTP_X_OPERATOR_ID=str(returning_operator.id))
    assert response.status_code == 200, response.data
    data = response.data
    queued = data["current_execution"]
    assert data["status"] == queued["status"] == Status.QUEUED
    assert data["current_step"] == before["current_step"]
    assert data["active_material_lot"] == ""
    assert queued["attempt_number"] == original["attempt_number"] + 1
    assert queued["id"] != original["id"] and queued["queued_at"] == original["queued_at"]
    assert not queued["station_code"] and queued["started_at"] is None and queued["reserved_snapshot"] == {}
    assert not next(row["occupied"] for row in data["stations"] if row["code"] == started["station_code"])
    assert data["audit_events"][:-1] == before["audit_events"]
    returned = data["audit_events"][-1]
    assert returned["event_type"] == Event.RETURNED_TO_QUEUE
    assert returned["operator_id"] == returning_operator.id and returned["created_at"] >= started["created_at"]
    assert returned["station_code"] == started["station_code"] and returned["lots"] == started["lots"]
    assert request["reason"] in returned["detail"]
    assert current.step_executions.get(pk=original["id"]).status == ExecutionStatus.RETURNED
    assert not current.consumption_logs.exists()

    updated = pool(TI)
    assert updated.unreserved_available == titanium.unreserved_available + 48
    assert updated.reserved_quantity == titanium.reserved_quantity - 48
    assert updated.consumed_total == titanium.consumed_total
    for lot in updated.lots.all():
        previous = balances[lot.lot_number]
        assert lot.unreserved_available == previous.unreserved_available + released.get(lot.lot_number, 0)
        assert lot.consumed_total == previous.consumed_total


def test_stale_actions_cannot_change_a_returned_or_restarted_attempt():
    current = order(84)
    url = f"/api/v1/orders/{current.order_code}/"
    client = APIClient()
    original = client.get(url).data["current_execution"]
    payload = return_request(original["id"])
    returned = client.post(url + "return-to-queue/", payload, format="json")
    assert returned.status_code == 200
    assert client.post(url + "return-to-queue/", payload, format="json").status_code == 409
    start = {"station_code": original["station_code"], "execution_id": original["id"]}
    assert client.post(url + "start-step/", start, format="json").status_code == 409
    start["execution_id"] = returned.data["current_execution"]["id"]
    restart = client.post(url + "start-step/", start, format="json")
    assert restart.status_code == 200, restart.data
    assert restart.data["current_execution"]["id"] != original["id"]
    reserved = pool(TI).reserved_quantity
    complete = {"qa_verified": True, "consumptions": [{"resource_code": TI, "actual_quantity": 48}]}
    for endpoint, fields in [
        ("complete-step/", complete), ("hold/", {"hold_reason": "Inspect print"}), ("return-to-queue/", payload),
    ]:
        rejected = client.post(url + endpoint, {**fields, "execution_id": original["id"]}, format="json")
        assert rejected.status_code == 409, (endpoint, rejected.data)
    assert client.get(url).data == restart.data
    assert pool(TI).reserved_quantity == reserved
    assert current.audit_events.filter(event_type=Event.RETURNED_TO_QUEUE).count() == 1


def test_return_requires_reason_confirmation_and_execution_id_before_changing_anything():
    current = order(84)
    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/"
    before = client.get(url).data
    valid = return_request(before["current_execution"]["id"])
    reserved = pool(TI).reserved_quantity
    invalid = [
        ("reason", {**valid, "reason": "   "}),
        ("reason", {**valid, "reason": "x" * 241}),
        ("reason", {**valid, "reason": 123}),
        ("work_not_started", {**valid, "work_not_started": False}),
        ("work_not_started", {**valid, "work_not_started": "true"}),
        ("execution_id", {**valid, "execution_id": 0}),
    ]
    for field in valid:
        invalid.append((field, {key: item for key, item in valid.items() if key != field}))
    for field, request in invalid:
        result = client.post(url + "return-to-queue/", request, format="json")
        assert result.status_code == 400, result.data
        assert field in result.data["field_errors"]
    assert client.get(url).data == before
    assert pool(TI).reserved_quantity == reserved


@pytest.mark.parametrize("number", [83, 81, 73], ids=["queued", "held", "dispatched"])
def test_only_an_in_progress_order_can_return(number):
    client = APIClient()
    url = f"/api/v1/orders/{order(number).order_code}/"
    before = client.get(url).data
    response = client.post(url + "return-to-queue/", return_request(before["current_execution"]["id"]), format="json")
    assert response.status_code == 409, response.data
    assert client.get(url).data == before


def test_return_at_sterilization_preserves_the_previously_consumed_raw_lot():
    current = order(79)
    raw = current.consumption_logs.get(step__sequence_number=2)
    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/"
    before = client.get(url).data
    assert before["active_material_lot"] == raw.lot_number_snapshot
    response = client.post(url + "return-to-queue/", return_request(before["current_execution"]["id"]), format="json")
    assert response.status_code == 200, response.data
    assert response.data["active_material_lot"] == raw.lot_number_snapshot
    assert current.consumption_logs.get().quantity_consumed == raw.quantity_consumed
