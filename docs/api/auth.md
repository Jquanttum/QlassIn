# Authentication API (v1)

All errors use one shape: {"error": {"code": "...", "message": "...", "details"?: ..., "retry_after_seconds"?: n}}

Browser clients keep the session in an HttpOnly cookie and send the CSRF token in the X-CSRFToken header. Django rotates the CSRF token when a user signs in or signs up, so clients must read the csrftoken cookie again before every unsafe request, not cache it.

| Method | URL | Who | Purpose |
|---|---|---|---|
| GET | /api/v1/auth/csrf/ | Anyone | Sets the csrftoken cookie |
| POST | /api/v1/auth/login/ | Anyone (CSRF required, throttled) | Staff login with email and password |
| POST | /api/v1/auth/signup/lecturer/ | Anyone (CSRF required, throttled) | Create a lecturer account and place it in an institution |
| POST | /api/v1/auth/logout/ | Signed-in user (CSRF required) | Ends the session. 204, no body |
| GET | /api/v1/auth/me/ | Signed-in user | Current user and active memberships |

## POST /api/v1/auth/login/

Request: {"email": "lecturer@example.com", "password": "..."}

Validation: email must be a valid address (max 254 characters); password is required (max 128 characters).

Success (200): the "me" payload (see below).

Who may sign in: an active user holding an active institution_admin, department_admin or lecturer membership in an active institution. Students and platform superusers cannot use this endpoint (superusers use the Django admin).

| Status | Code | Meaning |
|---|---|---|
| 400 | validation_error | Missing or malformed fields (see details) |
| 401 | invalid_credentials | Wrong email or password, inactive account, or no staff access. All look identical on purpose |
| 403 | csrf_failed | Missing or stale CSRF token |
| 429 | rate_limited | Too many attempts. Includes retry_after_seconds |

## POST /api/v1/auth/signup/lecturer/

Creates the account, places it in an institution, signs the user in, and returns the "me" payload with status 201. Everything happens in one database transaction: if any step fails, nothing is kept.

Request fields:

| Field | Required | Notes |
|---|---|---|
| full_name | yes | 2 to 150 characters |
| email | yes | Becomes the sign-in name. Case-insensitive, must be new |
| password | yes | Must pass the password rules (length, not common, not like the email). Max 128 characters |
| mode | yes | "institution" or "personal" |
| institution_id | institution mode | Select an existing institution from the search results |
| new_institution | institution mode | {"name": "...", "timezone": "Africa/Accra"}. Use only when search finds no match |
| department_id | institution mode | An existing department of the chosen institution |
| new_department | institution mode | {"name": "..."}. Use only when the list has no match |

Rules: in institution mode give exactly one of institution_id or new_institution, and exactly one of department_id or new_department. A new institution cannot use an existing department_id. Personal mode takes no institution or department fields.

What the account receives:

- Selecting an existing institution gives the lecturer role only, marked unverified.
- Creating a new institution gives the lecturer role and the institution_admin role, and the institution is self_declared until a platform operator verifies it.
- Personal mode creates a private workspace (kind "personal") that never appears in search.

| Status | Code | Meaning |
|---|---|---|
| 400 | validation_error | Invalid fields (see details), including email already registered and weak passwords |
| 403 | csrf_failed | Missing or stale CSRF token |
| 409 | duplicate_name | The institution or department name already exists. details = {"kind": "institution" or "department", "existing_id": "..."} so the client can select it instead |
| 429 | rate_limited | Too many sign-ups from this address |

Known limitation: the email address is not verified yet (no email provider). Until it is, anyone can register an address they do not own.

Known behaviour: the response to an already-registered email says so. This helps genuine users and is limited by throttling; revisit when email verification exists.

## The "me" payload

{"user": {"id", "full_name", "email"}, "memberships": [{"id", "role", "member_id", "verified", "department": {"id", "name"} or null, "institution": {"id", "name", "code", "kind", "verification"}}]}

## Other error codes

not_authenticated (no active session), forbidden, not_found, method_not_allowed, conflict, invalid_request.

Note: DRF answers an unauthenticated request with HTTP 403 for session authentication. Clients must use the error code, not the status alone, to tell "not signed in" from "not allowed".
