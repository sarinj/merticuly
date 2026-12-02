from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from manufacturing.models import (
    Event, ExecutionStatus, Implant, ManufacturingOrder, OrderStepExecution, Priority,
    ResourceConsumptionLog, ResourcePool, Station, Status, StepResourceRequirement, WorkingStep,
)
from manufacturing.services import audit, resource_summary

STEPS = [
    ("cad-design", "CAD & 3D Design", "CAD", ["CAD-WS-01", "CAD-WS-02", "CAD-WS-03"]),
    ("3d-print-mill", "3D Print / Ti Mill", "3D Print", ["EOS M290 #01", "EOS M290 #02"]),
    ("post-process", "Post-Processing & Sterilize", "Sterilize", ["Furnace #01", "Autoclave #02"]),
    ("qc-inspection", "QC & Inspection", "QC", ["Zeiss CMM #01", "Optical Scan #02"]),
    ("udi-packaging", "Labelling & UDI", "UDI", ["Pack Bay #01", "Pack Bay #02"]),
]
TI, PEEK, MACH, LABOR, KIT = "ti-6al-4v", "peek-filament", "machine-hours", "specialist-labor", "udi-kit"
POOLS = [
    (TI, "Ti-6Al-4V Powder", "MATERIAL", "g", 950, 100, "LOT-TI-26119A"),
    (PEEK, "PEEK Filament", "MATERIAL", "g", 1820, 200, "LOT-PK-26044B"),
    (MACH, "DMLS / CNC Machine Time", "MACHINE", "hrs", 60, 8, ""),
    (LABOR, "Biomed & QC Labor", "LABOR", "hrs", 80, 10, ""),
    (KIT, "Sterile UDI Kit", "PACKAGING", "units", 50, 10, "LOT-UDI-2609"),
]
RECIPES = {
    Implant.CRANIAL_TI: (TI, 48, "1.5", "2.5", "1.5", ".5"),
    Implant.MANDIBULAR_TI: (TI, 42, "2", "2", "1.5", "1"),
    Implant.ORBITAL_TI: (TI, 30, "1.5", "1.5", "1", ".5"),
    Implant.CRANIAL_PEEK: (PEEK, 38, "1.5", "1.8", "1.5", ".5"),
}
ORDERS = [
    (85, Implant.ORBITAL_TI, 1, Status.IN_PROGRESS, 2, 115, 5),
    (86, Implant.MANDIBULAR_TI, 1, Status.IN_PROGRESS, 0, 72, 7),
    (91, Implant.ORBITAL_TI, 1, Status.QUEUED, None, 24, 9),
    (84, Implant.CRANIAL_TI, 2, Status.IN_PROGRESS, 1, 258, 3),
    (82, Implant.CRANIAL_TI, 2, Status.IN_PROGRESS, 0, 190, 4),
    (83, Implant.CRANIAL_TI, 2, Status.QUEUED, None, 100, 4),
    (79, Implant.CRANIAL_PEEK, 3, Status.IN_PROGRESS, 1, 125, 3),
    (81, Implant.MANDIBULAR_TI, 4, Status.ON_HOLD, 0, 702, -1),
    (76, Implant.ORBITAL_TI, 5, Status.IN_PROGRESS, 1, 40, 1),
    (74, Implant.CRANIAL_TI, 5, Status.DISPATCHED, 0, 60, -1),
    (73, Implant.CRANIAL_PEEK, 5, Status.DISPATCHED, 0, 60, -2),
    (72, Implant.MANDIBULAR_TI, 5, Status.DISPATCHED, 0, 60, -3),
]
HISTORICAL = [
    {LABOR: "9.5"}, {TI: "815", PEEK: "220", MACH: "22.5", LABOR: "6"},
    {MACH: "6.5", LABOR: "3"}, {MACH: "4", LABOR: "4.5"}, {KIT: "11", LABOR: "3.5"},
]


def recipes():
    return {
        implant: [{LABOR: cad}, {material: grams, MACH: machining, LABOR: "1"},
                  {MACH: sterilize, LABOR: ".5"}, {MACH: "1", LABOR: qc}, {KIT: "1", LABOR: ".5"}]
        for implant, (material, grams, cad, machining, sterilize, qc) in RECIPES.items()
    }


class Command(BaseCommand):
    help = "Install the exact twelve-order demo snapshot once, preserving subsequent activity."

    @transaction.atomic
    def handle(self, *args, **options):
        steps = {}
        for index, (code, name, short, stations) in enumerate(STEPS, 1):
            step, _ = WorkingStep.objects.get_or_create(sequence_number=index, defaults={
                "code": code, "name": name, "short_name": short,
                "max_concurrent_capacity": len(stations), "station_codes": stations,
            })
            steps[index] = step
            for station in stations:
                Station.objects.get_or_create(step=step, code=station)
        WorkingStep.objects.select_for_update(no_key=True).get(pk=steps[1].pk)
        if ManufacturingOrder.objects.filter(order_code="ORD-2026-091").exists():
            self.stdout.write("Demo data already installed.")
            return
        if ManufacturingOrder.objects.exists() or ResourcePool.objects.exists():
            raise CommandError("Seed the demo snapshot into an empty manufacturing database.")

        pools = {
            code: ResourcePool.objects.create(code=code, name=name, category=category, unit=unit,
                total_capacity=total, low_stock_threshold=threshold, active_lot_number=lot,
                consumed_quantity=Decimal("0"), reserved_quantity=Decimal("0"))
            for code, name, category, unit, total, threshold, lot in POOLS
        }
        matrix = recipes()
        StepResourceRequirement.objects.bulk_create([
            StepResourceRequirement(implant_category=implant, step=steps[index], resource=pools[code],
                                    baseline_quantity=quantity)
            for implant, rows in matrix.items() for index, row in enumerate(rows, 1)
            for code, quantity in row.items()
        ])
        now = timezone.now()
        completed = {index: [] for index in steps}
        dispatched_orders = []
        for number, implant, sequence, status, slot, elapsed, due in ORDERS:
            current = steps[sequence]
            created = now - timedelta(days=8, minutes=(100 - number) * 20)
            current_time = now - timedelta(minutes=elapsed)
            dispatched = status == Status.DISPATCHED
            finished = now + timedelta(days=due, minutes=-60) if dispatched else None
            material = RECIPES[implant][0]
            order = ManufacturingOrder.objects.create(
                order_code=f"ORD-2026-{number:03}", case_reference=f"CASE-TH-{4000 + number}",
                hospital_code={73: "BH-NEURO-02", 72: "BH-MAX-01"}.get(number, "BH-NEURO-04"),
                implant_category=implant, priority=Priority.URGENT if number in (84, 85, 83) else Priority.STANDARD,
                status=status, current_step=current, target_delivery_date=timezone.localdate() + timedelta(days=due),
                active_material_lot=pools[material].active_lot_number if sequence > 2 or
                    (sequence == 2 and status == Status.IN_PROGRESS) else "",
                udi_code=f"UDI-2026-{number:04}" if dispatched else None, created_at=created, completed_at=finished,
            )
            audit(order, Event.ORDER_CREATED, steps[1], f"{order.case_reference} queued for CAD.", at=created)
            for index in range(1, sequence + 1):
                step = steps[index]
                done = index < sequence or dispatched
                start = (finished - timedelta(hours=(5 - index) * 7 + 2) if dispatched
                         else current_time - timedelta(hours=(sequence - index) * 7))
                queued = status == Status.QUEUED and not done
                hold = status == Status.ON_HOLD and not done
                station = "" if queued else step.station_codes[slot if index == sequence else 0]
                operator = ("OP-ENG-04", "OP-AM-12", "OP-ST-02", "OP-QC-03", "OP-PKG-02")[index - 1]
                baseline = {code: Decimal(value) for code, value in matrix[implant][index - 1].items()}
                if number == 82 and index == 2:
                    baseline.update({TI: Decimal("42"), MACH: Decimal("2")})
                execution = OrderStepExecution.objects.create(
                    order=order, step=step, status=ExecutionStatus.COMPLETED if done else status,
                    station_code=station, started_at=None if queued else start,
                    started_by_operator="" if queued else operator,
                    completed_at=(finished if dispatched and index == 5 else start + timedelta(hours=2)) if done else None,
                    completed_by_operator=operator if done else "", qa_verified=done,
                    hold_reason="CMM +0.04mm variance" if hold else "", held_by_operator=operator if hold else "",
                    reserved_snapshot={} if queued else {code: str(q) for code, q in baseline.items()},
                    reserved_lots={} if queued else {code: pools[code].active_lot_number for code in baseline
                                                      if pools[code].active_lot_number},
                )
                OrderStepExecution.objects.filter(pk=execution.pk).update(queued_at=start if queued else start - timedelta(minutes=15))
                if queued:
                    continue
                audit(order, Event.STEP_STARTED, step, f"Started on {station}.", operator,
                      resource_summary([pools[code] for code in baseline], baseline), at=start)
                if done:
                    completed[index].append(execution)
                else:
                    for code, amount in baseline.items():
                        pools[code].reserved_quantity += amount
                if hold:
                    audit(order, Event.ORDER_HELD, step, execution.hold_reason, operator, at=start + timedelta(hours=1))
            if dispatched:
                dispatched_orders.append(order)

        for index, totals in enumerate(HISTORICAL, 1):
            actuals = {execution.pk: {} for execution in completed[index]}
            for code, total in totals.items():
                pool = pools[code]
                eligible = [execution for execution in completed[index] if code in execution.reserved_snapshot]
                remaining = Decimal(total)
                for index_in_pool, execution in enumerate(eligible):
                    amount = (remaining / (len(eligible) - index_in_pool)).quantize(Decimal(".01"))
                    if code == PEEK and execution.order.order_code == "ORD-2026-079":
                        amount = Decimal("38")
                    actuals[execution.pk][code] = amount
                    remaining -= amount
                    ResourceConsumptionLog.objects.create(
                        order=execution.order, step_execution=execution, step=execution.step, resource=pool,
                        quantity_consumed=amount, lot_number_snapshot=pool.active_lot_number or execution.station_code,
                        station_code=execution.station_code, operator_id=execution.completed_by_operator,
                        logged_at=execution.completed_at,
                    )
                    pool.consumed_quantity += amount
            for execution in completed[index]:
                actual = actuals[execution.pk]
                audit(execution.order, Event.STEP_COMPLETED, execution.step,
                      f"{execution.step.name} verified on {execution.station_code}.", execution.completed_by_operator,
                      resource_summary([pools[code] for code in actual], actual), at=execution.completed_at)
        for order in dispatched_orders:
            audit(order, Event.ORDER_DISPATCHED, order.current_step, f"Dispatched with {order.udi_code}.",
                  "OP-PKG-02", at=order.completed_at)
        ResourcePool.objects.bulk_update(pools.values(), ["consumed_quantity", "reserved_quantity"])
        self.stdout.write(self.style.SUCCESS("Installed twelve demo orders and reconciled resource balances."))
