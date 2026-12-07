from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import connection
from rest_framework.test import APIClient

from src.models import ManufacturingOrder, Status
from test.support import finish, order


@pytest.mark.usefixtures("seeded")
@pytest.mark.parametrize("endpoint", ["/api/v1/dashboard/summary/", "/api/v1/pipeline/"])
def test_floor_refresh_reads_a_consistent_snapshot_across_dispatch(endpoint):
    client = APIClient()
    before = client.get(endpoint).data
    order_code = order(76).order_code
    order_table = connection.ops.quote_name(ManufacturingOrder._meta.db_table)
    dispatched = False

    def dispatch():
        try:
            return finish(order(76)).status
        finally:
            connection.close()

    def dispatch_after_order_read(execute, sql, params, many, context):
        nonlocal dispatched
        result = execute(sql, params, many, context)
        if not dispatched and order_table in sql and sql.startswith("SELECT"):
            with ThreadPoolExecutor(max_workers=1) as worker:
                assert worker.submit(dispatch).result(timeout=10) == Status.DISPATCHED
            dispatched = True
        return result

    with connection.execute_wrapper(dispatch_after_order_read):
        during = client.get(endpoint)

    assert dispatched
    assert during.status_code == 200
    assert during.data == before
    after = client.get(endpoint).data
    final_step = after["steps"][-1]
    assert order_code not in [row["order_code"] for row in final_step["active_orders"]]
    assert final_step["active_count"] == before["steps"][-1]["active_count"] - 1
    if "dispatched_count" in after:
        assert after["dispatched_count"] == before["dispatched_count"] + 1
