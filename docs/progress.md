# QlassIn Progress Record

## Current stage
Phase 2: Identity and institutional foundation. Backend for lecturer signup, institution search and tenant isolation is done (Task 7A). Signup screen is next (Task 7B).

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
- Dev-only command create_test_lecturer
- Tests: 108 backend, 20 frontend, all passing; lint and build clean

## Outstanding
- Signup screen: institution and department search-and-select (Task 7B)
- Courses (classes) and roster import (Task 8); the lecturer defines the first class right after signup
- Signer service, enrolment window, join QR, student claim and index-number login (Task 9)
- Email verification and password reset (needs an email provider), contribution guide, threat model v0, status state diagram
- Institution administrator screens: approve lecturers (sets Membership.verified_at), merge or deactivate departments
- Platform operator tooling to verify institutions

## Known issues
- psql is not on PATH (full path: C:\Program Files\PostgreSQL\18\bin\psql.exe)
- Project path contains a space: always quote paths
- postgres superuser password needs a clean reset (postponed by owner; the previous one was exposed in chat)
- Email addresses are not verified at signup (no email provider yet): anyone can register an address they do not own
- Throttle counters live in process memory: a shared cache (for example Redis) is needed in production; NUM_PROXIES must match the real proxy count when deployed behind a proxy
- A department's institution is checked in code and tests, not by a database constraint (Django has no composite foreign keys)
- Unused Vite template assets remain in frontend

## Pending decisions
OD-011 (hosting), OD-012 (retention and privacy), DEVICE-SIGNAL and MANUAL-MARK (awaiting owner view)

## Versions in use
Python 3.13.17, Django 6.1.3, DRF 3.18.3, psycopg 3.3.8, Node v26.13.1, React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, Vitest 5.1.2, ESLint 10.15

## Migrations
accounts.0001_initial, institutions.0001_initial, institutions.0002_departments_and_verification

## API status
- GET /api/v1/health/ - public
- Auth and signup: see docs/api/auth.md
- Institutions: see docs/api/institutions.md
