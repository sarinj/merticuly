from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Barrier

import pytest
from django.core.management import call_command
from django.db import close_old_connections, connection
from django.db.models import Sum
from django.utils import timezone
from rest_framework.test import APIClient

from config.errors import Conflict
from manufacturing import services
from manufacturing.models import (
    Event, ExecutionStatus, ManufacturingOrder, ResourceConsumptionLog, ResourcePool,
    ResourceReplenishmentLog, Status, WorkingStep,
)

pytestmark = pytest.mark.django_db(transaction=True)


@pytest.fixture(autouse=True)
def seeded():
    call_command("seed_demo_data", verbosity=0)


def pool(code):
    return ResourcePool.objects.get(code=code)


def order(number):
    return ManufacturingOrder.objects.get(order_code=f"ORD-2026-{number:03}")


def finish(current, overrides=None):
    execution = current.step_executions.get(status=Status.IN_PROGRESS)
    actuals = {code: Decimal(value) for code, value in execution.reserved_snapshot.items()}
    actuals.update(overrides or {})
    return services.complete_step(
        current.order_code, [{"resource_code": code, "actual_quantity": value} for code, value in actuals.items()],
        "OP-AM-12", True,
    )


def intake(case="CASE-TH-4092"):
    return {
        "case_reference": case, "hospital_code": "BH-NEURO-04", "implant_category": "CRANIAL_TI",
        "target_delivery_date": timezone.localdate() + timedelta(days=1), "priority": "URGENT",
    }


def test_seed_reconciles_all_ledgers_and_is_idempotent():
    expected = {
        "ti-6al-4v": (815, 90, 45), "peek-filament": (220, 0, 1600),
        "machine-hours": (33, 7, 20), "specialist-labor": (26.5, 7.5, 46), "udi-kit": (11, 1, 38),
    }
    for code, values in expected.items():
        resource = pool(code)
        assert (resource.consumed_quantity, resource.reserved_quantity, resource.unreserved_available) == values
        assert resource.consumption_logs.aggregate(total=Sum("quantity_consumed"))["total"] == values[0]
    before = ResourceConsumptionLog.objects.count()
    call_command("seed_demo_data", verbosity=0)
    assert ManufacturingOrder.objects.count() == 12
    assert ResourceConsumptionLog.objects.count() == before


def test_create_enters_step_one_and_does_not_reserve():
    call = APIClient().post("/api/v1/orders/", intake(), format="json")
    assert call.status_code == 201, call.data
    created = ManufacturingOrder.objects.get(order_code=call.data["order_code"])
    assert created.status == Status.QUEUED
    assert created.current_step.sequence_number == 1
    assert created.step_executions.get().reserved_snapshot == {}
    assert created.audit_events.get().event_type == Event.ORDER_CREATED
    assert pool("specialist-labor").reserved_quantity == Decimal("7.5")


def test_start_checks_capacity_then_stock_and_replenishment_unlocks():
    client = APIClient()
    queued = order(83)
    url = f"/api/v1/orders/{queued.order_code}/start-step/"
    payload = {"station_code": "EOS M290 #01", "operator_id": "OP-AM-12"}
    response = client.post(url, payload, format="json")
    assert response.status_code == 409
    assert response.data["code"] == "station_unavailable"

    services.hold_order(order(82).order_code, "Check fixture alignment", "OP-QC-03")
    assert client.post(url, payload, format="json").data["code"] == "station_unavailable"
    services.resolve_hold(order(82).order_code, "REWORK", "OP-QC-03", 1, "Revise fixation geometry")
    services.replenish_resource("ti-6al-4v", Decimal("500"), "LOT-TI-26120B", "OP-INV-01")
    assert client.post(url, payload, format="json").status_code == 200
    assert ResourceReplenishmentLog.objects.get().quantity_added == 500
    assert pool("ti-6al-4v").active_lot_number == "LOT-TI-26120B"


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
    assert client.get("/api/v1/pipeline/").data["deficit_forecasts"][0]["order_code"] == queued.order_code
    assert client.post("/api/v1/resources/replenish/", {
        "resource_code": "ti-6al-4v", "quantity_added": "500", "lot_number": "LOT-TI-26120B", "operator_id": "OP-INV-01",
    }, format="json").status_code == 201
    assert client.get("/api/v1/pipeline/").data["deficit_forecasts"] == []
    assert client.post(url, payload, format="json").status_code == 200


def test_complete_records_actuals_and_lot_and_advances():
    current = order(84)
    old = pool("ti-6al-4v")
    advanced = finish(current, {"ti-6al-4v": Decimal("50.5")})
    updated = pool("ti-6al-4v")
    assert updated.reserved_quantity == old.reserved_quantity - 48
    assert updated.consumed_quantity == old.consumed_quantity + Decimal("50.5")
    assert updated.unreserved_available == Decimal("42.5")
    assert advanced.status == Status.QUEUED and advanced.current_step.sequence_number == 3
    log = current.consumption_logs.get(resource__code="ti-6al-4v")
    assert (log.lot_number_snapshot, log.station_code, log.operator_id) == ("LOT-TI-26119A", "EOS M290 #02", "OP-AM-12")


def test_failed_completion_rolls_back_every_resource_and_log():
    current = order(84)
    before = list(ResourcePool.objects.values_list("consumed_quantity", "reserved_quantity"))
    count = current.consumption_logs.count()
    with pytest.raises(Conflict):
        finish(current, {"specialist-labor": Decimal("100")})
    current.refresh_from_db()
    assert current.status == Status.IN_PROGRESS
    assert current.consumption_logs.count() == count
    assert list(ResourcePool.objects.values_list("consumed_quantity", "reserved_quantity")) == before


def test_final_step_dispatches_once():
    dispatched = finish(order(76))
    assert dispatched.status == Status.DISPATCHED
    assert dispatched.udi_code == "UDI-2026-0076"
    assert dispatched.completed_at
    assert dispatched.audit_events.filter(event_type=Event.ORDER_DISPATCHED).count() == 1
    assert dispatched.step_executions.get(step__sequence_number=5).qa_verified
    assert dispatched.consumption_logs.get(step__sequence_number=5, resource__code="udi-kit").lot_number_snapshot == "LOT-UDI-2609"


def test_hold_resume_and_rework_preserve_consumption_and_attempts():
    held = order(81)
    before = list(ResourcePool.objects.values_list("consumed_quantity", "reserved_quantity"))
    log_ids = set(held.consumption_logs.values_list("pk", flat=True))
    resumed = services.resolve_hold(held.order_code, "RESUME", "OP-QC-03")
    assert resumed.step_executions.get(status=Status.IN_PROGRESS).station_code == "Zeiss CMM #01"
    assert list(ResourcePool.objects.values_list("consumed_quantity", "reserved_quantity")) == before
    services.hold_order(held.order_code, "Variance still present", "OP-QC-03")
    assert list(ResourcePool.objects.values_list("consumed_quantity", "reserved_quantity")) == before
    reworked = services.resolve_hold(held.order_code, "REWORK", "OP-QC-03", 2, "Revise fixation geometry")
    assert reworked.status == Status.QUEUED
    assert reworked.current_step.sequence_number == 2
    assert reworked.step_executions.get(status=Status.QUEUED).attempt_number == 2
    assert reworked.step_executions.get(step__sequence_number=4).status == ExecutionStatus.REWORKED
    assert set(reworked.consumption_logs.values_list("pk", flat=True)) == log_ids
    assert pool("machine-hours").reserved_quantity == 6
    assert pool("specialist-labor").reserved_quantity == Decimal("6.5")
    assert list(ResourcePool.objects.values_list("consumed_quantity", flat=True)) == [row[0] for row in before]


def test_concurrent_starts_compete_for_one_station():
    assert connection.vendor == "postgresql"
    first = order(91)
    second = services.create_order(**intake())
    barrier = Barrier(2)

    def start(code):
        close_old_connections()
        try:
            barrier.wait(timeout=5)
            return services.start_step(code, "CAD-WS-02", "OP-ENG-04").status
        except Conflict as exc:
            return exc.get_codes()
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(start, [first.order_code, second.order_code]))
    assert set(results) == {Status.IN_PROGRESS, "station_unavailable"}
    cad = WorkingStep.objects.get(sequence_number=1)
    assert cad.executions.filter(station_code="CAD-WS-02", status=Status.IN_PROGRESS).count() == 1
    assert pool("specialist-labor").reserved_quantity == Decimal("9")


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
