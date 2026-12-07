from decimal import Decimal

import pytest

from src.bootstrap import orders
from src.domain.errors import Conflict, InvalidFields
from src.models import Event, ExecutionStatus, Resource, Status
from test.support import PACK, PEEK, TI, UDI, actor, finish, latest_hold_id, order, pool, prepare_split_order


pytestmark = pytest.mark.usefixtures("seeded")


def test_complete_records_actuals_and_lot_and_advances():
    current = order(84)
    old = pool(TI)
    advanced = finish(current, {TI: Decimal("50.5")})
    updated = pool(TI)
    assert updated.reserved_quantity == old.reserved_quantity - 48
    assert updated.consumed_total == old.consumed_total + Decimal("50.5")
    assert updated.unreserved_available == Decimal("42.5")
    assert advanced.status == Status.QUEUED and advanced.current_step.sequence_number == 3
    log = current.consumption_logs.get(resource__code=TI)
    assert (log.lot_number_snapshot, log.station_code, log.operator_id) == ("LOT-TI-26119A", "EOS M290 #02", actor("OP-AM-12").id)


def test_failed_completion_rolls_back_every_resource_and_log():
    current = order(84)
    before = list(Resource.objects.values_list("consumed_total", "reserved_quantity"))
    count = current.consumption_logs.count()
    with pytest.raises(Conflict):
        finish(current, {TI: Decimal("94")})
    current.refresh_from_db()
    assert current.status == Status.IN_PROGRESS
    assert current.consumption_logs.count() == count
    assert list(Resource.objects.values_list("consumed_total", "reserved_quantity")) == before


def test_final_step_dispatches_once():
    dispatched = finish(order(76))
    assert dispatched.status == Status.DISPATCHED
    assert dispatched.udi_code == "UDI-2026-0076"
    assert dispatched.completed_at
    assert dispatched.audit_events.filter(event_type=Event.ORDER_DISPATCHED).count() == 1
    assert dispatched.step_executions.get(step__sequence_number=5).qa_verified
    assert dispatched.consumption_logs.get(step__sequence_number=5, resource__code=UDI).lot_number_snapshot == "LOT-UDI-2609"


def test_hold_resolution_requires_a_reviewed_hold_id():
    held = order(81)
    with pytest.raises(InvalidFields):
        orders.resolve_hold(held.order_code, "RESUME", actor("OP-QC-03"), hold_id=None)
    held.refresh_from_db()
    assert held.status == Status.ON_HOLD


def test_hold_resume_and_rework_preserve_consumption_and_attempts():
    held = order(81)
    before = list(Resource.objects.values_list("consumed_total", "reserved_quantity"))
    log_ids = set(held.consumption_logs.values_list("pk", flat=True))
    orders.resolve_hold(held.order_code, "RESUME", actor("OP-QC-03"), hold_id=latest_hold_id(held))
    assert held.step_executions.get(status=Status.IN_PROGRESS).station_code == "Zeiss CMM #01"
    assert list(Resource.objects.values_list("consumed_total", "reserved_quantity")) == before
    orders.hold_order(held.order_code, "Variance still present", actor("OP-QC-03"))
    assert list(Resource.objects.values_list("consumed_total", "reserved_quantity")) == before
    orders.resolve_hold(held.order_code, "REWORK", actor("OP-QC-03"), 2, "Revise fixation geometry",
                        hold_id=latest_hold_id(held), consumptions=[])
    held.refresh_from_db()
    reworked = held
    assert reworked.status == Status.QUEUED
    assert reworked.current_step.sequence_number == 2
    assert reworked.step_executions.get(status=Status.QUEUED).attempt_number == 2
    assert reworked.step_executions.get(step__sequence_number=4).status == ExecutionStatus.REWORKED
    assert set(reworked.consumption_logs.values_list("pk", flat=True)) == log_ids
    assert list(Resource.objects.values_list("consumed_total", "reserved_quantity")) == before
    assert list(Resource.objects.values_list("consumed_total", flat=True)) == [row[0] for row in before]


def test_rework_releases_held_pack_without_refunding_raw_material():
    current = order(79)
    pool_before = pool(PEEK).consumed_total
    orders.hold_order(current.order_code, "Check sterilization cycle", actor("OP-QC-03"))
    assert pool(PACK).reserved_quantity == 1
    orders.resolve_hold(current.order_code, "REWORK", actor("OP-QC-03"), 2, "Repeat fabrication",
                        hold_id=latest_hold_id(current), consumptions=[])
    current.refresh_from_db()
    reworked = current
    assert reworked.step_executions.get(status=Status.QUEUED).attempt_number == 2
    assert pool(PACK).reserved_quantity == 0
    assert pool(PACK).consumed_total == 5
    assert pool(PEEK).consumed_total == pool_before
    assert current.consumption_logs.filter(resource__code=PEEK).exists()


def test_rework_releases_stock_across_every_reserved_lot():
    current = prepare_split_order()
    orders.hold_order(current.order_code, "Review printer setup", actor("OP-QC-03"))
    assert pool(TI).unreserved_available == 2
    orders.resolve_hold(current.order_code, "REWORK", actor("OP-QC-03"), 1, "Repeat design",
                        hold_id=latest_hold_id(current), consumptions=[])
    assert pool(TI).unreserved_available == 50
    assert pool(TI).lots.get(lot_number="LOT-TI-SPLIT").reserved_quantity == 0
    assert pool(TI).lots.get(lot_number="LOT-TI-26119A").reserved_quantity == 48
