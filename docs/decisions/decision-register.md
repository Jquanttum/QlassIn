# QlassIn Decision Register

Status key: CONFIRMED = approved by owner. PROVISIONAL = recommended, awaiting validation. OPEN = needs a decision. DEFERRED = later phase.

| ID | Decision | Status | Notes |
|---|---|---|---|
| NAME | Product name is QlassIn | CONFIRMED | Dev folder/database may keep QATTEND identifiers |
| STACK | Django + DRF + PostgreSQL; React + TypeScript + Vite PWA | CONFIRMED | From master prompt |
| MODES | Individual lecturer and institutional modes | CONFIRMED | Architecture-ready from the start |
| AUTH-BASE | Students sign in with Student ID + password | CONFIRMED | SSO later |
| PILOT-OFFLINE | Lecturer online, student offline first | CONFIRMED | Scenario C deferred |
| OD-001 | Lecturer-offline sessions | DEFERRED | Phase 8, needs own threat model |
| OD-002 | QR rotation interval | PROVISIONAL | Start 30 s, configurable, test 15/30/45 s |
| OD-003 | Token expiry | PROVISIONAL | Rotation + 30 s grace, +/-2 min skew tolerance |
| OD-004 | Offline evidence acceptance | PROVISIONAL | Confirm if clean; Requires attention if clock inconsistent |
| OD-005 | Capture/sync windows | PROVISIONAL | Lecturer-configurable within institution limits |
| OD-006 | Late exceptions | PROVISIONAL | Lecturer/department admin, mandatory reason, audited |
| OD-007 | PWA storage | PROVISIONAL | IndexedDB via Dexie; native fallback if tests fail |
| OD-008 | Auth mechanism | PROVISIONAL | Django sessions + CSRF, Argon2id |
| OD-009 | Key custody | OPEN | Recommended: backend signing, one key per institution. Needs owner approval |
| OD-010 | Tenancy | PROVISIONAL | Shared schema, institution FK; lecturer personal workspace |
| OD-011 | Hosting provider/region | OPEN | Needs budget and data-governance input |
| OD-012 | Retention and privacy policy | OPEN | Needs institutional/legal input |
| OD-013 | Notifications | PROVISIONAL | In-app first, email later |
