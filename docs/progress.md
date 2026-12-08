# QlassIn Progress Record

## Current stage
Phase 2: Identity and institutional foundation. Courses and rosters work end to end: API (Task 8A) and screens (Task 8B). The student enrolment QR is next (Task 9).

## Completed
- Environment inspected; PostgreSQL 18 running; database qattend_db and role qattend_user created
- Repository, docs baseline, README and decision register
- Django project with PostgreSQL configuration (secrets in git-ignored backend/.env)
- Custom User, Institution, Department and Membership models with database constraints
- Public health endpoint with database check
- Staff auth API: csrf, login, logout, me; CSRF enforced; throttling; stable error format
- Lecturer signup API: select-or-create institution and department, duplicate prevention, personal workspace mode, all-or-nothing transaction
- Public institution and department search (throttled, minimal fields)
- Tenant isolation helpers (apps/institutions/access.py) and adversarial cross-institution tests
- Throttle fix: X-Forwarded-For can no longer be used to dodge per-address limits (NUM_PROXIES = 0)
- React frontend: API client with rotating CSRF handling, sign-in screen, signed-in page, sign-out, server status
- Lecturer signup screen: account details, workplace choice, institution search-and-select (or add new), department search-and-select (or add new), duplicate hand-off to the existing record, personal workspace route
- Signed-in page shows department and an 'Awaiting confirmation' badge for unconfirmed memberships
- Dev-only command create_test_lecturer
- Courses and rosters API: create and list classes, archive and re-open, class list with add, remove and CSV import, with adversarial access tests (checked by deliberately breaking the rules)
- Class screens: signed-in navigation, My classes (search, filter, paging), create a class, class page with class list (add, remove with confirmation, search, CSV upload with a row-by-row report), archive and re-open with confirmation
- Personal-workspace lecturers can create classes (default department General)
- Session-ended handling: any request that finds the session gone returns the user to sign-in
- Tests: 188 backend, 78 frontend, all passing; lint and build clean

## Outstanding
- Signer service, enrolment window, join QR, student claim and index-number login (Task 9)
- Create-class department list shows at most 20 departments (plus the lecturer's own); add search if an institution has many
- Email verification and password reset (needs an email provider), contribution guide, threat model v0, status state diagram
- Institution administrator screens: approve lecturers (sets Membership.verified_at), merge or deactivate departments
- Platform operator tooling to verify institutions

## Known issues
- Rosters hold student names and index numbers (personal data): retention and deletion rules are still open (OD-012)
- There is no audit table yet: course and roster changes are written to the server log only
- psql is not on PATH (full path: C:\Program Files\PostgreSQL\18\bin\psql.exe)
- Project path contains a space: always quote paths
- postgres superuser password needs a clean reset (postponed by owner; the previous one was exposed in chat)
- Email addresses are not verified at signup (no email provider yet): anyone can register an address they do not own
- Throttle counters live in process memory: a shared cache (for example Redis) is needed in production; NUM_PROXIES must match the real proxy count when deployed behind a proxy
- A department's institution is checked in code and tests, not by a database constraint (Django has no composite foreign keys)
- Unused Vite template assets remain in frontend
- Signup and class screens are tested with automated tests and a faked server; they need a real-browser pass (keyboard, phone-width screen)

## Pending decisions
OD-011 (hosting), OD-012 (retention and privacy), DEVICE-SIGNAL and MANUAL-MARK (awaiting owner view)

## Versions in use
Python 3.13.17, Django 6.1.3, DRF 3.18.3, psycopg 3.3.8, Node v26.13.1, React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, Vitest 5.1.2, ESLint 10.15

## Migrations
accounts.0001_initial, institutions.0001_initial, institutions.0002_departments_and_verification, courses.0001_initial

## API status
- GET /api/v1/health/ - public
- Auth and signup: see docs/api/auth.md
- Institutions: see docs/api/institutions.md
- Courses and rosters: see docs/api/courses.md
