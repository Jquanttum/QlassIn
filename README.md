# QlassIn

**Attendance without complexity.**

QlassIn is an offline-first, secure university attendance platform. Lecturers display short-lived, digitally signed QR challenges. Students scan them, even without internet, and the server validates the evidence when it arrives.

## Status

Milestone 1 is complete: the React/TypeScript frontend talks to the Django REST API, which is backed by PostgreSQL. Phase 2 (identity, institutions, courses) is in progress. See docs/progress.md.

## Repository layout

- backend/ - Django, Django REST Framework, PostgreSQL
- frontend/ - React, TypeScript, Vite
- docs/ - decisions, progress record and (later) architecture and security documents

## Prerequisites

Windows 11 with PowerShell, Python 3.13, Node.js, Git, and PostgreSQL 18 running locally.

## First-time setup

Database: using psql as the postgres superuser, create the role qattend_user (with a strong password and the CREATEDB right, which the test runner needs) and the database qattend_db owned by it. Never commit the password.

Backend (from the repository root):

    cd backend
    python -m venv .venv
    .venv\Scripts\Activate.ps1
    pip install -r requirements\dev.txt
    Copy-Item .env.example .env

Then open backend\.env and fill in DJANGO_SECRET_KEY and DB_PASSWORD. The .env file is git-ignored. Finally:

    python manage.py migrate

Frontend (from the repository root):

    cd frontend
    npm.cmd install

## Run (two terminals)

    cd backend
    .venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000

    cd frontend
    npm.cmd run dev

Open http://localhost:5173/ . The Vite dev server forwards /api to Django, so the browser sees one origin.

## Tests

    cd backend
    .venv\Scripts\python.exe -m pytest

    cd frontend
    npm.cmd test
    npm.cmd run lint
    npm.cmd run build

## Security

Never commit passwords, signing keys, database credentials or student data. Configuration lives in environment variables (backend\.env, which is git-ignored).

## Documentation

- Decisions: docs/decisions/decision-register.md
- Progress: docs/progress.md
