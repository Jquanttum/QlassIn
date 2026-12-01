# QlassIn Progress Record

## Current stage
Phase 2: Identity and institutional foundation (Phase 1 backend milestone reached)

## Completed
- Environment inspected and recorded
- PostgreSQL 18 running; database qattend_db and role qattend_user created
- Repository initialised with docs baseline
- Django project with PostgreSQL configuration (secrets in git-ignored backend/.env)
- Custom User, Institution and Membership models with DB constraints
- First migrations applied; 18 automated tests

## Outstanding
- Vite + React + TypeScript scaffold and frontend-to-backend health check (Milestone 1)
- DRF health endpoint
- Authentication (login backend, sessions, CSRF)
- Tenant-scoped querying helpers and cross-tenant tests
- Courses and enrolments

## Known issues
- psql is not on PATH (full path: C:\Program Files\PostgreSQL\18\bin\psql.exe)
- Project path contains a space: always quote paths
- postgres superuser password needs a clean reset (the previous one was exposed in chat)

## Pending architectural decisions
OD-009, OD-011, OD-012, LOGIN-ID (see decision register)

## Migrations
accounts.0001_initial, institutions.0001_initial

## API status
None yet
