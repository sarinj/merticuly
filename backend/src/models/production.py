from django.db import models
from django.db.models import Q


class WorkingStep(models.Model):
    sequence_number = models.PositiveSmallIntegerField(unique=True)
    code = models.SlugField(unique=True)
    name = models.CharField(max_length=80)
    short_name = models.CharField(max_length=40)
    max_concurrent_capacity = models.PositiveSmallIntegerField()
    station_codes = models.JSONField(default=list)

    class Meta:
        ordering = ["sequence_number"]
        constraints = [
            models.CheckConstraint(condition=Q(sequence_number__range=(1, 5)), name="valid_step_sequence"),
            models.CheckConstraint(condition=Q(max_concurrent_capacity__gte=0), name="nonnegative_step_capacity"),
        ]


class Station(models.Model):
    step = models.ForeignKey(WorkingStep, on_delete=models.PROTECT, related_name="stations")
    code = models.CharField(max_length=40)
    is_down = models.BooleanField(default=False)

    class Meta:
        ordering = ["code"]
        constraints = [models.UniqueConstraint(fields=["step", "code"], name="unique_step_station")]
