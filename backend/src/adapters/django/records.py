from ...domain.errors import NotFound
from ...models import Event, OrderAuditEvent


def latest_hold_ids(order_id, step_id):
    return OrderAuditEvent.objects.filter(
        order_id=order_id, step_id=step_id, event_type=Event.ORDER_HELD,
    ).order_by("-pk").values_list("pk", flat=True)


def get_row(queryset, **lookup):
    model = queryset.model
    try:
        return queryset.get(**lookup)
    except model.DoesNotExist as exc:
        raise NotFound(f"No {model._meta.object_name} matches the given query.") from exc
