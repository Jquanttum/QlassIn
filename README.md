# QlassIn

**Attendance without complexity.**

QlassIn is an offline-first, secure university attendance platform. Lecturers display short-lived, digitally signed QR challenges. Students scan them, even without internet, and the server validates the evidence when it arrives.

## Status

Phase 1: engineering foundation. See docs/progress.md.

## Stack

- Backend: Python, Django, Django REST Framework, PostgreSQL
- Frontend: React, TypeScript, Vite (PWA)
- Offline storage: IndexedDB

## Documentation

- Decisions: docs/decisions/decision-register.md
- Progress: docs/progress.md

## Security note

Never commit passwords, signing keys, database credentials or student data. Configuration lives in environment variables (.env, which is git-ignored).
