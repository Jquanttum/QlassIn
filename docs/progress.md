# QlassIn Progress Record

## Current stage
Phase 2: Identity and institutional foundation. Staff sign-in works end to end (API and screen).

## Completed
- Environment inspected; PostgreSQL 18 running; database qattend_db and role qattend_user created
- Repository, docs baseline, README and decision register
- Django project with PostgreSQL configuration (secrets in git-ignored backend/.env)
- Custom User, Institution and Membership models with database constraints
- Public health endpoint with database check
- Staff auth API: csrf, login, logout, me; CSRF enforced (including on login); throttling; stable error format; documented in docs/api/auth.md
- React frontend: API client that handles the rotating CSRF token, sign-in screen, signed-in page, sign-out, server status card
- Dev-only command create_test_lecturer
- Tests: 47 backend, 20 frontend, all passing; lint and build clean

## Outstanding
- Institution and department search-and-select; lecturer signup (Task 7)
- Tenant-scoped query helpers and cross-tenant access tests (Task 7)
- Courses (classes) and roster import (Task 8)
- Signer service, enrolment window, join QR, student claim and index-number login (Task 9)
- Password reset (needs an email provider), contribution guide, threat model v0, status state diagram

## Known issues
- psql is not on PATH (full path: C:\Program Files\PostgreSQL\18\bin\psql.exe)
- Project path contains a space: always quote paths
- postgres superuser password needs a clean reset (postponed by owner; the previous one was exposed in chat)
- Login throttling identifies clients by network address: needs a proxy-count setting behind a production reverse proxy
- Unused Vite template assets remain in frontend (hero.png, react.svg, vite.svg, icons.svg)

## Pending decisions
OD-011 (hosting), OD-012 (retention and privacy), DEVICE-SIGNAL and MANUAL-MARK (awaiting owner view)

## Versions in use
Python 3.13.17, Django 6.1.3, DRF 3.18.3, psycopg 3.3.8, Node v26.13.1, React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, Vitest 5.1.2, ESLint 10.15

## Migrations
accounts.0001_initial, institutions.0001_initial

## API status
- GET /api/v1/health/ - public
- GET /api/v1/auth/csrf/, POST /api/v1/auth/login/, POST /api/v1/auth/logout/, GET /api/v1/auth/me/ - see docs/api/auth.md
