from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from threading import Barrier

import pytest
from django.db import close_old_connections, connection

from src.adapters.django.orders import DjangoOrderSession
from src.application.ports import Intake
from src.bootstrap import orders
from src.domain.errors import Conflict
from src.domain.inventory import Consumption
from src.models import Event, ExecutionStatus, Status, WorkingStep
from test.support import TI, actor, finish, intake, order, pool


pytestmark = pytest.mark.usefixtures("seeded")


def test_failed_audit_rolls_back_completion_after_stock_writes(monkeypatch):
    current = order(84)
    before = pool(TI)
    logs = current.consumption_logs.count()

    def fail_audit(*args, **kwargs):
        raise RuntimeError("Could not record audit event")

    monkeypatch.setattr(DjangoOrderSession, "audit", fail_audit)
    with pytest.raises(RuntimeError, match="Could not record audit event"):
        finish(current)

    current.refresh_from_db()
    updated = pool(TI)
    assert (updated.consumed_total, updated.reserved_quantity) == (before.consumed_total, before.reserved_quantity)
    assert current.consumption_logs.count() == logs
    assert current.status == Status.IN_PROGRESS
    assert current.step_executions.get(step__sequence_number=2).status == ExecutionStatus.IN_PROGRESS


def test_concurrent_starts_compete_for_one_station():
    assert connection.vendor == "postgresql"
    first = order(91)
    second = orders.create_order(Intake(**intake()))
    barrier = Barrier(2)

    def start(code):
        close_old_connections()
        try:
            barrier.wait(timeout=5)
            return orders.start_step(code, "CAD-WS-02", actor("OP-ENG-04")).status
        except Conflict as exc:
            return exc.code
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(start, [first.order_code, second.order_code]))
    assert set(results) == {Status.IN_PROGRESS, "station_unavailable"}
    cad = WorkingStep.objects.get(sequence_number=1)
    assert cad.executions.filter(station_code="CAD-WS-02", status=Status.IN_PROGRESS).count() == 1
    assert pool(TI).reserved_quantity == 90


def test_concurrent_return_and_completion_record_one_outcome():
    current = order(84)
    execution = current.step_executions.get(status=Status.IN_PROGRESS)
    before = pool(TI)
    operator = actor("OP-AM-12")
    barrier = Barrier(2)

    def submit(action, **kwargs):
        close_old_connections()
        try:
            barrier.wait(timeout=5)
            return action(current.order_code, execution_id=execution.pk, operator=operator, **kwargs).status
        except Conflict as exc:
            return exc.code
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as workers:
        returned = workers.submit(submit, orders.return_to_queue, reason="Wrong order", work_not_started=True)
        completed = workers.submit(submit, orders.complete_step, qa_verified=True, consumptions=[Consumption(TI, Decimal(48))])
    assert {returned.result(), completed.result()} == {Status.QUEUED, "invalid_state"}
    current.refresh_from_db()
    execution.refresh_from_db()
    after = pool(TI)
    assert current.status == Status.QUEUED
    assert after.reserved_quantity == before.reserved_quantity - 48
    events = current.audit_events.filter(step=execution.step, event_type__in=[Event.RETURNED_TO_QUEUE, Event.STEP_COMPLETED])
    if returned.result() == Status.QUEUED:
        assert (current.current_step_id, execution.status) == (execution.step_id, ExecutionStatus.RETURNED)
        assert events.get().event_type == Event.RETURNED_TO_QUEUE
        assert after.consumed_total == before.consumed_total and not execution.consumption_logs.exists()
    else:
        assert current.current_step.sequence_number == 3 and execution.status == ExecutionStatus.COMPLETED
        assert events.get().event_type == Event.STEP_COMPLETED
        assert after.consumed_total == before.consumed_total + 48 and execution.consumption_logs.get().quantity_consumed == 48
