from django.conf import settings

from ...application.ports import Actor
from ...domain.errors import InvalidFields
from ...models import User


def as_actor(user: User) -> Actor:
    return Actor(user.pk, user.operator_code)


def active_operator(operator_id: int | None = None) -> User:
    active = User.objects.filter(is_active=True, account__isnull=True)
    if operator_id is None:
        user = active.filter(operator_code=settings.DEMO_OPERATOR_CODE).first()
    else:
        user = active.filter(pk=operator_id).first()
    if user is None:
        raise InvalidFields({"operator": "Choose an active operator from the sidebar."})
    return user


def operator_directory() -> dict:
    def profile(user: User) -> dict:
        return {"id": user.pk, "operator_code": user.operator_code, "name": user.name, "role": user.role}

    return {
        "default": profile(active_operator()),
        "operators": [profile(user) for user in User.objects.filter(is_active=True, account__isnull=True)],
    }


def resolve_actor(operator_id: int | None) -> Actor:
    return as_actor(active_operator(operator_id))
