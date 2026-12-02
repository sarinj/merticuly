from rest_framework.exceptions import APIException, ValidationError
from rest_framework.views import exception_handler as drf_handler


class Conflict(APIException):
    status_code = 409
    default_code = "conflict"


def exception_handler(exc, context):
    response = drf_handler(exc, context)
    if response is None:
        return None
    invalid = isinstance(exc, ValidationError)
    detail = response.data.get("detail") if isinstance(response.data, dict) else None
    response.data = {
        "code": "validation_error" if invalid else getattr(detail, "code", "request_error"),
        "message": "Check the submitted fields." if invalid else str(detail or "Request failed."),
        "field_errors": response.data if invalid else {},
    }
    return response
