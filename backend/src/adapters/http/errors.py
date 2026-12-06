from rest_framework.exceptions import APIException, NotFound as DRFNotFound, ValidationError
from rest_framework.views import exception_handler as drf_handler

from ...domain import errors


class ConflictResponse(APIException):
    status_code = 409


def exception_handler(exc, context):
    if isinstance(exc, errors.Conflict):
        exc = ConflictResponse(str(exc), code=exc.code)
    elif isinstance(exc, errors.InvalidFields):
        exc = ValidationError(exc.fields)
    elif isinstance(exc, errors.NotFound):
        exc = DRFNotFound(str(exc))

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
