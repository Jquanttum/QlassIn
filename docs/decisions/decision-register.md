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
| OD-009 | Key custody: backend signs QR challenges, one Ed25519 key per institution, private key never in the student app, signing behind a Signer interface | CONFIRMED | Owner approved. Private-key storage mechanism is designed in the signing task |
| OD-010 | Tenancy | PROVISIONAL | Shared schema, institution FK; lecturer personal workspace |
| OD-011 | Hosting provider/region | OPEN | Needs budget and data-governance input |
| OD-012 | Retention and privacy policy | OPEN | Needs institutional/legal input |
| OD-013 | Notifications | PROVISIONAL | In-app first, email later |
| PK-UUID | UUID primary keys for users, institutions and memberships | PROVISIONAL | Non-guessable IDs; fits client-generated UUIDs for offline evidence |
| ID-MODEL | User is a global identity; role and Student/Staff ID live on Membership | PROVISIONAL | Student IDs are only unique within an institution |
| LOGIN-ID | Students log in with index number + password; the student never types a university name | CONFIRMED | Owner decision. Institution is learned from a lecturer QR code |
| PLATFORM-ADMIN | Platform administrator is the Django superuser, not a membership | PROVISIONAL | Keeps platform access separate from tenant roles |
| NO-CASCADE | Institution and membership relations use PROTECT, never cascade delete | PROVISIONAL | Preserves attendance evidence |
| ONBOARD-QR | First-time students are assigned to university, department and class by a lecturer QR code | CONFIRMED | Owner decision |
| LECT-SIGNUP | Lecturer defines university, department and class at signup | CONFIRMED | Owner decision |
| LOGIN-MECH | Device remembers the institution learned from the QR; new device = scan any class QR once | PROVISIONAL | Resolves index-number collisions across institutions |
| STAFF-LOGIN | Staff log in with email + password | CONFIRMED | Owner decision. Password reset needs an email provider (open) |
| CLAIM-WINDOW-ROSTER | Join works only while the lecturer enrolment window is open, and the index number must be on the roster | CONFIRMED | Owner decision |
| INST-SELECT | Lecturer signup searches existing institutions (and departments) and selects one; create new only if none matches | CONFIRMED | Owner decision. Public search needs rate limiting |
| ACTIVATE-ONLINE | First account activation requires internet; offline scanning works afterwards | PROVISIONAL | Accounts live on the server |
| CLAIM-APPROVAL | Lecturer approves first-time claims with an approve-all-matching button; duplicate claims never auto-approve; claims can be revoked (audited) | CONFIRMED | Owner decision |
| INST-VERIFY | Lecturers who join an institution by selection show as unverified until the institution admin approves; never blocks them | PROVISIONAL | Mitigates false-affiliation risk |
| FE-API-ORIGIN | Dev frontend reaches the API through a Vite proxy (same origin); production uses a reverse proxy | PROVISIONAL | Simplifies session cookies and CSRF; CORS stays configured as a fallback |
| CLAIM-APPROVAL | Lecturer approves first-time claims with an approve-all-matching button; duplicate claims never auto-approve; claims can be revoked (audited) | CONFIRMED | Owner decision |
| INST-VERIFY | Lecturers who join an institution by selection show as unverified until the institution admin approves; never blocks them | PROVISIONAL | Mitigates false-affiliation risk |
| FE-API-ORIGIN | Dev frontend reaches the API through a Vite proxy (same origin); production uses a reverse proxy | PROVISIONAL | Simplifies session cookies and CSRF; CORS stays configured as a fallback |
| DEVICE-SIGNAL | Each app installation has a random ID; two accounts submitting from one installation in a session are both flagged Requires attention | PROVISIONAL | Detect and flag, never auto-block. Weak signal: storage can be cleared. Never claim it prevents proxy attendance |
| MANUAL-MARK | Lecturer can mark a roster student present manually with a mandatory reason; audited and labelled separately | PROVISIONAL | Fallback for students without a capable phone |
| SESSION-POLICY | Staff sessions last 12 hours; login limited to 5 attempts per minute per email and 20 per minute per address | PROVISIONAL | Tune with pilot feedback |
| API-ERRORS | Every API error uses {"error": {"code", "message"}} with stable codes | PROVISIONAL | Documented in docs/api/auth.md |
| PERSONAL-WORKSPACE | A lecturer without a university gets a private workspace (kind personal), never listed in search | PROVISIONAL | Supports individual lecturer mode (OD-010) |
| TENANT-404 | Non-members get 404 identical to a missing institution; members lacking a role get 403; roles are checked per institution | PROVISIONAL | Stops id probing; tests in tests/test_tenant_isolation.py |
| FOUNDER-ADMIN | The lecturer who creates a new institution becomes its first administrator; the institution stays self-declared until verified | PROVISIONAL | Refines INST-VERIFY |
| SIGNUP-EMAIL-UNVERIFIED | Signup does not verify email ownership until an email provider exists; signup says when an email is already registered | PROVISIONAL | Known risk; fix before a real pilot (OD-013) |
| CLASS-AFTER-SIGNUP | The lecturer creates the first class right after signing in (Task 8), not inside the signup form | PROVISIONAL | Deviation from LECT-SIGNUP: courses do not exist yet |
| PROXY-COUNT | NUM_PROXIES is 0 now; set it to the real proxy count when deploying behind a reverse proxy | PROVISIONAL | Part of hosting decision OD-011. Prevents throttle bypass via X-Forwarded-For |
| SIGNUP-FLOW | Lecturer signup is four steps (account, workplace, institution, department); personal route is two steps; search comes before add-new | PROVISIONAL | Refines LECT-SIGNUP and INST-SELECT |
| DUP-HANDOFF | On a duplicate-name response the screen switches to the existing record instead of showing an error | PROVISIONAL | Prevents duplicate institutions and departments |
| UNCONFIRMED-BADGE | The signed-in page marks memberships nobody has confirmed with an amber "Awaiting confirmation" badge | PROVISIONAL | Implements the unverified signal from INST-VERIFY |
| COURSE-MODEL | A class is a code, title, academic year, semester and optional section; one per institution for each combination; archived, never deleted | PROVISIONAL | Owner accepted the proposed defaults |
| COURSE-ACCESS | Assigned lecturers and institution admins reach a class; everyone else gets 404; access ends with the staff membership | PROVISIONAL | Tests in tests/test_course_tenancy.py |
| ROSTER-IMPORT | CSV with index_number and full_name; tolerant headers; UTF-8 or Windows-1252; 1 MB and 2000 rows; good rows saved, bad rows reported; idempotent | PROVISIONAL | Excel import may follow |
| ROSTER-REMOVE | Removing a student deactivates the entry; adding again reactivates it | PROVISIONAL | Keeps history |
| NAME-SAFETY | Names starting with = + - or @ are refused; exports must still neutralise them | PROVISIONAL | Prevents spreadsheet formula injection |
| DEPT-ADMIN-CLASSES | Department administrators have no class access yet | DEFERRED | Add with department-level reports |
| HASH-ROUTING | Screens use address-bar hash routes (#/classes) with a small built-in router, not a routing library | PROVISIONAL | Fewer dependencies; revisit if nested or protected routes are needed |
| CONFIRM-IN-PAGE | Archiving a class and removing a student ask for confirmation inside the page, not with browser pop-ups | PROVISIONAL | Accessible and testable |
| SESSION-ENDED | Any request that finds the session gone returns the user to sign-in | PROVISIONAL | Sessions last 12 hours (SESSION-POLICY) |
| PERSONAL-DEPT | A personal workspace gets one default department named General for its classes | PROVISIONAL | Fixes classes for lecturers who teach on their own |
