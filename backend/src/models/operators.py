from django.db import models


class User(models.Model):
    operator_code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=100)
    role = models.CharField(max_length=80, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "id"]
