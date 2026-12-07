import pytest
from rest_framework.test import APIClient

from src.bootstrap import orders
from src.models import Event
from test.support import TI, actor, finish, order, pool


@pytest.mark.usefixtures("seeded")
@pytest.mark.parametrize(("number", "previous_lot"), [(84, ""), (81, "LOT-TI-26118C")])
def test_zero_use_print_releases_stock_and_shows_only_previously_consumed_raw_material(number, previous_lot):
    current = order(number)
    if previous_lot:
        finish(order(84))
        orders.resolve_hold(current.order_code, "REWORK", actor("OP-QA-01"), 2, "Repeat printing",
                            hold_id=current.audit_events.get(event_type=Event.ORDER_HELD).pk, consumptions=[])
        orders.start_step(current.order_code, "EOS M290 #02", actor("OP-AM-12"))

    client = APIClient()
    url = f"/api/v1/orders/{current.order_code}/"
    execution = client.get(url).data["current_execution"]
    reserved_lot, = execution["requirements"][0]["reserved_lots"]
    assert reserved_lot != previous_lot
    titanium = pool(TI)
    response = client.post(url + "complete-step/", {
        "execution_id": execution["id"], "qa_verified": True,
        "consumptions": [{"resource_code": TI, "lot_number": reserved_lot, "actual_quantity": 0}],
    }, format="json")

    assert response.status_code == 200, response.data
    assert response.data["current_step"]["sequence_number"] == 3
    assert response.data["active_material_lot"] == previous_lot
    assert not current.consumption_logs.filter(step_execution_id=execution["id"]).exists()
    assert pool(TI).unreserved_available == titanium.unreserved_available + execution["requirements"][0]["reserved_quantity"]
    matches = client.get("/api/v1/orders/", {"search": reserved_lot}).data["results"]
    assert current.order_code not in [row["order_code"] for row in matches]
