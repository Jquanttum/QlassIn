# Authentication API (v1)

All errors use one shape: {"error": {"code": "...", "message": "...", "details"?: ..., "retry_after_seconds"?: n}}

Browser clients keep the session in an HttpOnly cookie and send the CSRF token in the X-CSRFToken header. Django rotates the CSRF token when a user signs in, so clients must read the csrftoken cookie again before every unsafe request, not cache it.

| Method | URL | Who | Purpose |
|---|---|---|---|
| GET | /api/v1/auth/csrf/ | Anyone | Sets the csrftoken cookie |
| POST | /api/v1/auth/login/ | Anyone (CSRF required, throttled) | Staff login with email and password |
| POST | /api/v1/auth/logout/ | Signed-in user (CSRF required) | Ends the session. 204, no body |
| GET | /api/v1/auth/me/ | Signed-in user | Current user and active memberships |

## POST /api/v1/auth/login/

Request: {"email": "lecturer@example.com", "password": "..."}

Validation: email must be a valid address (max 254 characters); password is required (max 128 characters).

Success (200): {"user": {"id", "full_name", "email"}, "memberships": [{"id", "role", "member_id", "institution": {"id", "name", "code"}}]}

Who may sign in: an active user holding an active institution_admin, department_admin or lecturer membership in an active institution. Students and platform superusers cannot use this endpoint (superusers use the Django admin).

| Status | Code | Meaning |
|---|---|---|
| 400 | validation_error | Missing or malformed fields (see details) |
| 401 | invalid_credentials | Wrong email or password, inactive account, or no staff access. All look identical on purpose |
| 403 | csrf_failed | Missing or stale CSRF token |
| 429 | rate_limited | Too many attempts. Includes retry_after_seconds |

## Other error codes

not_authenticated (no active session), forbidden, not_found, method_not_allowed, invalid_request.

Note: DRF answers an unauthenticated request with HTTP 403 for session authentication. Clients must use the error code, not the status alone, to tell "not signed in" from "not allowed".
