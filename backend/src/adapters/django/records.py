from ...domain.errors import NotFound


def get_row(queryset, **lookup):
    model = queryset.model
    try:
        return queryset.get(**lookup)
    except model.DoesNotExist as exc:
        raise NotFound(f"No {model._meta.object_name} matches the given query.") from exc
