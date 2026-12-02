import math

from rest_framework import exceptions
from rest_framework.views import exception_handler


class ApiConflict(exceptions.APIException):
    """A 409 with its own stable code and optional machine-readable details."""

    status_code = 409
    default_detail = "That already exists."

    def __init__(self, code, message, details=None):
        super().__init__(detail=message)
        self.api_code = code
        self.details = details


_CODE_BY_STATUS = {
    400: "invalid_request",
    401: "not_authenticated",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    415: "invalid_request",
    429: "rate_limited",
}

_MESSAGES = {
    "invalid_request": "The request could not be understood.",
    "validation_error": "Some of the information you entered is not valid.",
    "not_authenticated": "Please sign in to continue.",
    "forbidden": "You do not have permission to do that.",
    "csrf_failed": "Your session could not be verified. Refresh the page and try again.",
    "not_found": "We could not find what you asked for.",
    "method_not_allowed": "That action is not supported here.",
    "conflict": "That conflicts with something that already exists.",
    "rate_limited": "Too many attempts. Please wait a moment and try again.",
    "error": "Something went wrong.",
}


def api_exception_handler(exc, context):
    """Return every API error in one stable shape: {"error": {"code", "message"}}."""
    response = exception_handler(exc, context)
    if response is None:
        return None

    code = _CODE_BY_STATUS.get(response.status_code, "error")
    message = None
    if isinstance(exc, exceptions.ValidationError):
        code = "validation_error"
    elif isinstance(exc, (exceptions.NotAuthenticated, exceptions.AuthenticationFailed)):
        # DRF reports a missing session as 403; the code still says why.
        code = "not_authenticated"
    elif response.status_code == 403 and "CSRF" in str(getattr(exc, "detail", "")):
        code = "csrf_failed"
    elif isinstance(exc, ApiConflict):
        code = exc.api_code
        message = str(exc.detail)

    error = {"code": code, "message": message or _MESSAGES.get(code, _MESSAGES["error"])}
    if isinstance(exc, exceptions.ValidationError):
        error["details"] = response.data
    if isinstance(exc, ApiConflict) and exc.details:
        error["details"] = exc.details
    if isinstance(exc, exceptions.Throttled) and exc.wait is not None:
        error["retry_after_seconds"] = math.ceil(exc.wait)

    response.data = {"error": error}
    return response
