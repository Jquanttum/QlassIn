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
| PK-UUID | UUID primary keys for users, institutions and memberships | PROVISIONAL | Non-guessable IDs; fits client-generated UUIDs for offline evidence |
| ID-MODEL | User is a global identity; role and Student/Staff ID live on Membership | PROVISIONAL | Student IDs are only unique within an institution |
| LOGIN-ID | Students log in with index number + password; the student never types a university name | CONFIRMED | Owner decision. Institution is learned from a lecturer QR code
| PLATFORM-ADMIN | Platform administrator is the Django superuser, not a membership | PROVISIONAL | Keeps platform access separate from tenant roles |
| NO-CASCADE | Institution and membership relations use PROTECT, never cascade delete | PROVISIONAL | Preserves attendance evidence |
| ONBOARD-QR | First-time students are assigned to university, department and class by a lecturer QR code | CONFIRMED | Owner decision |
| LECT-SIGNUP | Lecturer defines university, department and class at signup | CONFIRMED | Owner decision |
| LOGIN-MECH | Device remembers the institution learned from the QR; new device = scan any class QR once | PROVISIONAL | Resolves index-number collisions across institutions |
| STAFF-LOGIN | Staff log in with email + password | PROVISIONAL | Not yet confirmed by owner |
| CLAIM-POLICY | Join needs open enrolment window, roster match and lecturer approval (pending until approved) | PROVISIONAL | Prevents index-number squatting |
| INST-VERIFY | Lecturer-created institutions are self-declared until a platform operator verifies them | PROVISIONAL | Prevents duplicate or lookalike institutions |
| ACTIVATE-ONLINE | First account activation requires internet; offline scanning works afterwards | PROVISIONAL | Accounts live on the server |
