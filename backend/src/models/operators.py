from django.conf import settings
from django.db import models


class User(models.Model):
    operator_code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=80, blank=True)
    is_active = models.BooleanField(default=True)
    account = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name="manufacturing_operator",
    )

    class Meta:
        ordering = ["name", "id"]
        permissions = [("release_quality_hold", "Can release manufacturing quality holds")]
