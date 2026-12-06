from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from src.adapters.django.operators import as_actor
from src.application.ports import Intake
from src.bootstrap import inventory, orders
from src.domain.inventory import Consumption
from src.models import (
    AdjustmentReason, Implant, ManufacturingOrder, MaterialLot, Priority, Resource, User, ResourceCategory, ResourceCode,
    ImplantPiece, MaterialTiming, Station, Status, StepMaterialRequirement, WorkingStep,
)

STEPS = [
    ("cad-design", "CAD & 3D Design", "CAD", ["CAD-WS-01", "CAD-WS-02", "CAD-WS-03"]),
    ("3d-print-mill", "3D Print / Ti Mill", "3D Print", ["EOS M290 #01", "EOS M290 #02"]),
    ("post-process", "Post-Processing & Sterilize", "Sterilize", ["Furnace #01", "Autoclave #02"]),
    ("qc-inspection", "QC & Inspection", "QC", ["Zeiss CMM #01", "Optical Scan #02"]),
    ("udi-packaging", "Labelling & UDI", "UDI", ["Pack Bay #01", "Pack Bay #02"]),
]
POOLS = [
    (ResourceCode.TI_POWDER, ResourceCategory.RAW_BIOMATERIAL, "g", 105, 60, "LOT-TI-26118C"),
    (ResourceCode.PEEK_FILAMENT, ResourceCategory.RAW_BIOMATERIAL, "g", 500, 100, "LOT-PK-26044B"),
    (ResourceCode.STERILE_PACK, ResourceCategory.STERILE_CONSUMABLE, "units", 50, 10, "LOT-SP-2603"),
    (ResourceCode.UDI_KIT, ResourceCategory.PACKAGING_KIT, "units", 50, 10, "LOT-UDI-2609"),
]
RAW_MATERIALS = {
    Implant.CRANIAL_TI: (ResourceCode.TI_POWDER, 48),
    Implant.MANDIBULAR_TI: (ResourceCode.TI_POWDER, 42),
    Implant.ORBITAL_TI: (ResourceCode.TI_POWDER, 18),
    Implant.CRANIAL_PEEK: (ResourceCode.PEEK_FILAMENT, 38),
}
ORDERS = [
    (85, Implant.ORBITAL_TI, 1, Status.IN_PROGRESS, 2, 115, 1),
    (86, Implant.MANDIBULAR_TI, 1, Status.IN_PROGRESS, 0, 72, 7),
    (91, Implant.ORBITAL_TI, 1, Status.QUEUED, None, 24, 9),
    (84, Implant.CRANIAL_TI, 2, Status.IN_PROGRESS, 1, 258, 0),
    (82, Implant.MANDIBULAR_TI, 2, Status.IN_PROGRESS, 0, 190, 4),
    (83, Implant.CRANIAL_TI, 2, Status.QUEUED, None, 100, 4),
    (79, Implant.CRANIAL_PEEK, 3, Status.IN_PROGRESS, 1, 125, 3),
    (81, Implant.MANDIBULAR_TI, 4, Status.ON_HOLD, 0, 702, -1),
    (76, Implant.ORBITAL_TI, 5, Status.IN_PROGRESS, 1, 40, 1),
    (74, Implant.CRANIAL_TI, 5, Status.DISPATCHED, 0, 60, -1),
    (73, Implant.CRANIAL_PEEK, 5, Status.DISPATCHED, 0, 60, -2),
    (72, Implant.MANDIBULAR_TI, 5, Status.DISPATCHED, 0, 60, -3),
]
# Other stations are occupied during these two historical bookings.
HISTORY_STATIONS = {
    (82, 1): "CAD-WS-02",
    (76, 4): "Optical Scan #02",
}
OPERATORS = ("OP-ENG-04", "OP-AM-12", "OP-ST-02", "OP-QC-03", "OP-PKG-02")
TI_LOT = "LOT-TI-26119A"


def recipes():
    return {
        implant: {
            2: (code, Decimal(grams)),
            3: (ResourceCode.STERILE_PACK, Decimal(1)),
            5: (ResourceCode.UDI_KIT, Decimal(1)),
        }
        for implant, (code, grams) in RAW_MATERIALS.items()
    }


def seed_qa_reviewer():
    if not settings.DEMO_QA_PASSWORD:
        return
    code = "OP-QA-01"
    account, created = get_user_model().objects.get_or_create(username=code)
    if created:
        account.set_password(settings.DEMO_QA_PASSWORD)
        account.save(update_fields=["password"])
        permission = Permission.objects.get(content_type__app_label="manufacturing", codename="release_quality_hold")
        account.user_permissions.add(permission)
        User.objects.create(operator_code=code, name="Demo QA Reviewer", role="Quality Assurance", account=account)


class Command(BaseCommand):
    help = "Install the twelve-order material-stock demo once, preserving subsequent activity."

    @transaction.atomic
    def handle(self, *args, **options):
        seed_qa_reviewer()
        profiles = {
            "OP-AM-12": ("Somchai Charoen", "Lead AM Engineer"),
            "OP-AM-08": ("Anucha Prasert", "AM Engineer"),
            "OP-ENG-04": ("Narinrat Wong", "Design Engineer"),
            "OP-AM-09": ("Thanawat Boon", "AM Engineer"),
            "OP-ST-02": ("Supaporn Chai", "Sterilization Technician"),
            "OP-PKG-02": ("Pimchanok Lee", "Packaging Technician"),
        }
        actors = {}
        for code in dict.fromkeys((*OPERATORS, *profiles)):
            name, role = profiles.get(code, (code, ""))
            user, _ = User.objects.get_or_create(
                operator_code=code,
                defaults={"name": name, "role": role, "is_active": code in ("OP-AM-12", "OP-AM-08")},
            )
            actors[code] = as_actor(user)
        initialize_stations = not ManufacturingOrder.objects.exists()
        steps = {}
        for index, (code, name, short, stations) in enumerate(STEPS, 1):
            step, _ = WorkingStep.objects.get_or_create(sequence_number=index, defaults={
                "code": code, "name": name, "short_name": short,
                "max_concurrent_capacity": len(stations), "station_codes": stations,
            })
            steps[index] = step
            if initialize_stations:
                for station in stations:
                    Station.objects.get_or_create(step=step, code=station)
        WorkingStep.objects.select_for_update(no_key=True).get(pk=steps[1].pk)
        if ManufacturingOrder.objects.filter(order_code="ORD-2026-091", case_reference="CASE-TH-4091").exists():
            self.stdout.write("Demo data already installed.")
            return
        if ManufacturingOrder.objects.exists() or Resource.objects.exists():
            raise CommandError("Seed the demo snapshot into an empty manufacturing database.")

        for code, label in Implant.choices:
            ImplantPiece.objects.get_or_create(code=code, defaults={"name": label})
        pools = {
            code: Resource.objects.create(
                code=code, name=code.label, category=category, unit=unit,
                total_stock=total, low_stock_threshold=threshold, active_lot_number=lot,
            )
            for code, category, unit, total, threshold, lot in POOLS
        }
        now = timezone.now()
        received = now - timedelta(days=7)
        for pool in pools.values():
            MaterialLot.objects.create(resource=pool, lot_number=pool.active_lot_number,
                                       total_stock=pool.total_stock, received_at=received)
        inventory.replenish_stock(
            ResourceCode.TI_POWDER, Decimal("182.5"), TI_LOT, actors["OP-AM-12"],
            "Incoming EOS Ti-6Al-4V batch", at=received + timedelta(days=1),
        )
        matrix = recipes()
        StepMaterialRequirement.objects.bulk_create([
            StepMaterialRequirement(implant_id=implant, step=steps[sequence], resource=pools[code],
                                    baseline_quantity=quantity)
            for implant, rows in matrix.items() for sequence, (code, quantity) in rows.items()
        ])

        today = timezone.localdate(now)
        active = []
        # Replay finished work before occupying the stations in the resulting snapshot.
        for number, implant, sequence, status, slot, elapsed, due in ORDERS:
            dispatched = status == Status.DISPATCHED
            checkpoint = now + timedelta(days=due, minutes=-60) if dispatched else now - timedelta(minutes=elapsed)
            first_start = checkpoint - timedelta(hours=(sequence - 1) * 7)
            created = first_start - timedelta(hours=2) if sequence > 1 or status != Status.QUEUED else checkpoint
            intake = Intake(
                case_reference=f"CASE-TH-{4000 + number}",
                hospital_code={73: "BH-NEURO-02", 72: "BH-MAX-01"}.get(number, "BH-NEURO-04"),
                implant_category=implant, priority=Priority.URGENT if number in (84, 85, 83) else Priority.STANDARD,
                target_delivery_date=today + timedelta(days=due),
            )
            order = orders.create_order(intake, order_code=f"ORD-2026-{number:03}", at=created)
            last_completed = sequence if dispatched else sequence - 1
            for index in range(1, last_completed + 1):
                start = first_start + timedelta(hours=(index - 1) * 7)
                finish = start + timedelta(hours=2) if not (dispatched and index == sequence) else checkpoint
                if dispatched and index == sequence:
                    start = finish - timedelta(hours=2)
                elif status == Status.QUEUED and index == last_completed:
                    finish = checkpoint
                operator_code = OPERATORS[index - 1]
                if index == 2:
                    operator_code = "OP-AM-08" if implant == Implant.CRANIAL_PEEK else "OP-AM-09"
                operator = actors[operator_code]
                station = HISTORY_STATIONS.get((number, index), steps[index].station_codes[0])
                orders.start_step(order.order_code, station, operator, at=start)
                recipe = matrix[implant].get(index)
                actual = (Consumption(*recipe),) if recipe else ()
                orders.complete_step(order.order_code, actual, operator, True, at=finish)
            if status in (Status.IN_PROGRESS, Status.ON_HOLD):
                active.append((order.order_code, sequence, slot, checkpoint, status))

        for code, sequence, slot, started, status in active:
            orders.start_step(code, steps[sequence].station_codes[slot], actors[OPERATORS[sequence - 1]], at=started)
            if status == Status.ON_HOLD:
                orders.hold_order(code, "CMM +0.04mm variance", actors["OP-QC-03"], at=started + timedelta(hours=1))
        inventory.adjust_stock(
            ResourceCode.TI_POWDER, TI_LOT, Decimal("47.5"), Decimal("45"), AdjustmentReason.CYCLE_COUNT,
            actors["OP-AM-12"], "Sieve residue loss after the cycle count",
        )
        # Publish the Settings example after pinning the twelve historical orders to their original recipes.
        StepMaterialRequirement.objects.filter(step__sequence_number__in=[3, 5]).update(timing=MaterialTiming.COMPLETE)
        StepMaterialRequirement.objects.create(implant_id=Implant.CRANIAL_TI, step=steps[2],
                                              resource=pools[ResourceCode.PEEK_FILAMENT], baseline_quantity=12)
        ImplantPiece.objects.update(revision=2)
        self.stdout.write(self.style.SUCCESS("Replayed twelve demo orders with reconciled physical stock."))
