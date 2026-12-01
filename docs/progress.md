# QlassIn Progress Record

## Current stage
Phase 2: Identity and institutional foundation. Milestone 1 (frontend, backend and PostgreSQL talking) is complete.

## Completed
- Environment inspected; PostgreSQL 18 running; database qattend_db and role qattend_user created
- Repository, docs baseline, README and decision register
- Django project with PostgreSQL configuration (secrets in git-ignored backend/.env)
- Custom User, Institution and Membership models with database constraints
- Public health endpoint GET /api/v1/health/ with database check and tests
- React/TypeScript frontend with server-status screen, Vite proxy to the API, lint, tests and build
- Tests: 21 backend, 3 frontend, all passing

## Outstanding
- Authentication: login, logout, session and CSRF endpoints, throttling
- Institution and department search-and-select; lecturer signup
- Tenant-scoped query helpers and cross-tenant access tests
- Courses (classes) and roster import
- Signer service, enrolment window, join QR and student claim (index number login)
- Contribution guide, threat model v0, status state diagram

## Known issues
- psql is not on PATH (full path: C:\Program Files\PostgreSQL\18\bin\psql.exe)
- Project path contains a space: always quote paths
- postgres superuser password needs a clean reset (the previous one was exposed in chat)
- Unused Vite template assets remain in frontend (hero.png, react.svg, vite.svg, icons.svg)

## Pending decisions
OD-011 (hosting), OD-012 (retention and privacy), CLAIM-APPROVAL, STAFF-LOGIN (see decision register)

## Versions in use
Python 3.13.17, Django 6.1.3, DRF 3.18.3, psycopg 3.3.8, Node v26.13.1, React 19.3.1, Vite 8.4.0, TypeScript 6.0.3, Vitest 5.1.2, ESLint 10.15

## Migrations
accounts.0001_initial, institutions.0001_initial

## API status
- GET /api/v1/health/ - implemented, public, tested
