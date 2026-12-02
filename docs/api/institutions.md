# Institutions API (v1)

Errors use the same shape as docs/api/auth.md.

| Method | URL | Who | Purpose |
|---|---|---|---|
| GET | /api/v1/institutions/search/?q= | Anyone (throttled) | Find institutions by name while signing up |
| GET | /api/v1/institutions/{id}/departments/?q= | Anyone (throttled) | List departments of an institution while signing up |
| GET | /api/v1/institutions/{id}/ | Any active member of that institution | Institution details |
| GET | /api/v1/institutions/{id}/members/?q=&limit=&offset= | Institution administrators of that institution | Member list (personal data) |

## Search (public)

q must have at least 3 letters after whitespace is trimmed (400 validation_error otherwise). Matching is case-insensitive and finds the text anywhere in the name; names that start with the text come first. At most 10 results. Only active institutions of kind "institution" are returned: personal workspaces and inactive institutions are never listed.

Result fields: id, name, code, verified. Nothing else is exposed (no creator, no counts).

Throttle: 60 requests per minute per address.

## Departments (public)

Active departments of a listable institution, sorted by name, at most 20, optionally filtered by q. Fields: id, name. Unknown, inactive or personal institutions return 404.

## Access rules (tenant isolation)

All tenant-scoped endpoints take their permissions from the caller's own active memberships, never from the id in the URL.

| Situation | Response |
|---|---|
| Not signed in | 403 with code not_authenticated |
| Signed in, not a member of that institution (or it does not exist, or it is inactive) | 404. Identical to a missing institution, so ids cannot be probed |
| Member, but lacking the required role | 403 forbidden |
| Member with the required role | 200 |

Roles are checked per institution: administrator rights in one institution give nothing in another. Platform superusers have no tenant access through this API.

## Members list

Institution administrators only. Fields: id, full_name, email, role, member_id, department, verified, is_active. Search q matches name, email or member id within that institution only. Paginated: default 50, maximum 100 per page; response is {"count", "next", "previous", "results"}.

## Developer rule

New tenant-owned endpoints must use apps/institutions/access.py (get_institution_or_404, require_role, scope_to_user, institutions_for) and must add cross-institution tests to tests/test_tenant_isolation.py.
