from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

from src.adapters.django.operators import as_actor
from src.bootstrap import inventory, orders
from src.domain.inventory import Consumption
from src.models import Event, ManufacturingOrder, Resource, ResourceCode, Status, User


TI = ResourceCode.TI_POWDER
PEEK = ResourceCode.PEEK_FILAMENT
PACK = ResourceCode.STERILE_PACK
UDI = ResourceCode.UDI_KIT


def pool(code):
    return Resource.objects.get(code=code)


def order(number):
    return ManufacturingOrder.objects.get(order_code=f"ORD-2026-{number:03}")


def latest_hold_id(current):
    return current.audit_events.filter(event_type=Event.ORDER_HELD).latest("pk").pk


def actor(code):
    user, _ = User.objects.get_or_create(operator_code=code, defaults={"name": code, "is_active": False})
    return as_actor(user)


def finish(current, overrides=None):
    execution = current.step_executions.get(status=Status.IN_PROGRESS)
    actuals = {code: Decimal(value) for code, value in execution.reserved_snapshot.items()}
    actuals.update(overrides or {})
    orders.complete_step(
        current.order_code, [Consumption(code, value) for code, value in actuals.items()], actor("OP-AM-12"), True,
    )
    current.refresh_from_db()
    return current


def intake(case="CASE-TH-4092"):
    return {
        "case_reference": case, "hospital_code": "BH-NEURO-04", "implant_category": "CRANIAL_TI",
        "target_delivery_date": timezone.localdate() + timedelta(days=1), "priority": "URGENT",
    }


def prepare_split_order():
    finish(order(82), {TI: Decimal(67)})
    assert pool(TI).unreserved_available == 20
    inventory.replenish_stock(TI, Decimal(30), "LOT-TI-SPLIT", actor("OP-INV-01"))
    current = order(83)
    orders.start_step(current.order_code, "EOS M290 #01", actor("OP-AM-12"))
    return current
