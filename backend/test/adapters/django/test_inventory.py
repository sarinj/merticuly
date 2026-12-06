from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from threading import Barrier

import pytest
from django.db import close_old_connections, connection

from src.bootstrap import inventory
from src.domain.errors import Conflict
from src.models import StockAdjustment
from test.support import TI, actor, pool


pytestmark = pytest.mark.usefixtures("seeded")


def test_concurrent_stock_counts_cannot_overwrite_the_same_lot():
    operator = actor("OP-AM-12")
    barrier = Barrier(2)

    def adjust(counted):
        close_old_connections()
        try:
            barrier.wait(timeout=5)
            return inventory.adjust_stock(
                TI, "LOT-TI-26119A", Decimal(45), counted, "CYCLE_COUNT", operator, "Concurrent count",
            ).unreserved_available
        except Conflict as exc:
            return exc.code
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(adjust, [Decimal(40), Decimal(43)]))
    winner = next(result for result in results if isinstance(result, Decimal))
    assert results.count("stale_stock") == 1
    updated = pool(TI)
    assert updated.unreserved_available == updated.lots.get(lot_number="LOT-TI-26119A").unreserved_available == winner
    assert updated.reserved_quantity == 90
    assert StockAdjustment.objects.filter(note="Concurrent count", new_unreserved=winner).count() == 1
