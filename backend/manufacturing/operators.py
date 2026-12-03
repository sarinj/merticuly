from django.conf import settings
from rest_framework.exceptions import ValidationError

from .models import User


def current_operator(request=None):
    active = User.objects.filter(is_active=True)
    selected = request.headers.get("X-Operator-Id") if request is not None else None
    if selected is not None:
        user = active.filter(pk=int(selected)).first() if selected.isascii() and selected.isdecimal() and len(selected) <= 18 else None
    else:
        user = active.filter(operator_code=settings.DEMO_OPERATOR_CODE).first()
    if user is None:
        raise ValidationError({"operator": "Choose an active operator from the sidebar."}, code="invalid_operator")
    return user


def operator_data(user):
    return {"id": user.pk, "operator_code": user.operator_code, "name": user.name, "role": user.role}
