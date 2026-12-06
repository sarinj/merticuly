from decimal import Decimal
from itertools import groupby, pairwise
from operator import attrgetter

import pytest
from django.core.management import call_command
from django.db.models import Sum

from src.models import (
    ManufacturingOrder, MaterialConsumptionLog, OrderStepExecution, Resource,
    ResourceReplenishmentLog, StepMaterialRequirement, StockAdjustment,
)
from test.support import PACK, PEEK, TI, UDI, order, pool

pytestmark = pytest.mark.django_db(transaction=True)


def test_seed_has_no_overlapping_station_bookings():
    call_command("seed_demo_data", verbosity=0)
    bookings = OrderStepExecution.objects.exclude(started_at=None).order_by("step_id", "station_code", "started_at")
    for station, executions in groupby(bookings, key=attrgetter("step_id", "station_code")):
        for earlier, later in pairwise(executions):
            assert earlier.completed_at is not None, f"{station} was still occupied"
            assert earlier.completed_at <= later.started_at, f"{station} has overlapping executions"


def test_seed_reconciles_all_ledgers_and_is_idempotent():
    call_command("seed_demo_data", verbosity=0)
    expected = {TI: (150, 90, 45), PEEK: (76, 0, 424), PACK: (5, 1, 44), UDI: (3, 1, 46)}
    assert set(Resource.objects.values_list("code", flat=True)) == set(expected)
    for code, values in expected.items():
        resource = pool(code)
        assert (resource.consumed_total, resource.reserved_quantity, resource.unreserved_available) == values
        assert resource.available_stock == values[1] + values[2]
        assert resource.consumption_logs.aggregate(total=Sum("quantity_consumed"))["total"] == values[0]
        assert sum(lot.total_stock for lot in resource.lots.all()) == resource.total_stock
        assert sum(lot.consumed_total for lot in resource.lots.all()) == resource.consumed_total
        assert sum(lot.reserved_quantity for lot in resource.lots.all()) == resource.reserved_quantity
    assert StepMaterialRequirement.objects.count() == 13
    assert len(order(84).recipe_snapshot) == 3
    assert not StepMaterialRequirement.objects.filter(step__sequence_number__in=[1, 4]).exists()
    receipt = ResourceReplenishmentLog.objects.get(resource__code=TI)
    adjustment = StockAdjustment.objects.get(lot__resource__code=TI)
    assert adjustment.new_unreserved - adjustment.previous_unreserved == Decimal("-2.5")
    assert receipt.quantity_added + adjustment.new_unreserved - adjustment.previous_unreserved == 180
    split = order(74).consumption_logs.filter(resource__code=TI)
    assert dict(split.values_list("lot_number_snapshot", "quantity_consumed")) == {
        "LOT-TI-26118C": 45, "LOT-TI-26119A": 3,
    }
    before = MaterialConsumptionLog.objects.count()
    call_command("seed_demo_data", verbosity=0)
    assert ManufacturingOrder.objects.count() == 12
    assert MaterialConsumptionLog.objects.count() == before
    assert ResourceReplenishmentLog.objects.count() == StockAdjustment.objects.count() == 1
