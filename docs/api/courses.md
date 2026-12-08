# Courses and rosters API (v1)

Errors use the same shape as docs/api/auth.md. All endpoints need a signed-in user and are tenant-scoped.

| Method | URL | Purpose |
|---|---|---|
| GET | /api/v1/courses/ | List the classes you may manage |
| POST | /api/v1/courses/ | Create a class (you are assigned to it) |
| GET | /api/v1/courses/{id}/ | One class |
| PATCH | /api/v1/courses/{id}/ | Change the title, or archive or re-open it |
| GET | /api/v1/courses/{id}/roster/?q= | The class list (students expected in the class) |
| POST | /api/v1/courses/{id}/roster/ | Add one student |
| DELETE | /api/v1/courses/{id}/roster/{entry_id}/ | Remove one student (deactivates, never erases) |
| POST | /api/v1/courses/{id}/roster/import/ | Add students from a CSV file |

## Who can reach a class

A class is reachable if you are assigned to it AND still hold an active staff membership (lecturer, institution_admin or department_admin) in its institution, or if you are an institution_admin of that institution. Everyone else, including other lecturers in the same institution, students, and people from other institutions, gets a 404 that looks exactly like a missing class. Access ends the moment the staff membership ends, even though the assignment record remains. Department administrators have no class access yet.

## Create a class

Body: institution_id, code (2 to 30), title (3 to 200), academic_year, semester ("first", "second" or "third"), optional section (up to 30), optional department_id.

- You must hold a staff role in that institution (404 if you are not a member, 403 if you are only a student).
- department_id defaults to your own department in that institution; it must belong to the institution. A personal workspace has no departments, so its classes go in a default department named General.
- code and section are stored upper-case with single spaces. academic_year accepts 2026/2027, 2026-2027 or 2026 / 2027 and is stored as 2026/2027; the two years must be consecutive.
- One class per institution, code, section, academic year and semester. Otherwise 409 duplicate_course. details.existing_id is included only when you are allowed to see that class; the message suggests adding a section.

Response fields: id, code, title, academic_year, semester, section, is_active, institution {id, name}, department {id, name}, roster_count (active students only).

## List

Query: status=active (default), archived or all; q (code or title); academic_year; semester; institution (id). Paginated: default 50, maximum 100. Archived classes are hidden by default but stay reachable by id.

## Roster

Index numbers are stored upper-case with spaces removed (ps / csc / 21 / 0123 becomes PS/CSC/21/0123) and may use only letters, digits and / . _ - . Names are trimmed and must be 2 to 150 characters. Names starting with = + - or @ are refused so a spreadsheet can never treat them as a formula.

Removing a student only deactivates the entry. Adding the same index number again reactivates it with the new name. An already-active index number gives 409 already_on_roster. An archived class refuses roster changes with 409 course_archived (reading still works).

## CSV import

POST multipart/form-data with one field named file. Limits: 1 MB, 2000 rows, 20 uploads per hour per user.

- The first row is the header. Needed columns: index_number and full_name. Common alternatives are understood (Index No., Student ID, Name, Student Name). Extra columns are ignored.
- Comma, semicolon and tab separators are detected. UTF-8 (with or without BOM) and Windows-1252 text are accepted. Blank lines are skipped.
- Good rows are saved. Problem rows are reported and skipped. Importing the same file again adds nothing new.

Response (200): {"added", "reactivated", "skipped_existing", "error_count", "errors": [{"row", "message"}]} with at most 100 errors listed. Row numbers match the file, where row 1 is the header.

A file that is empty, binary, missing the two columns, too large or too long gets 400 validation_error with details.file.

## Developer rules

Use apps/courses/access.py (courses_for, get_course_or_404) for every course-scoped query, and add cross-tenant cases to tests/test_course_tenancy.py. Exports must still neutralise leading = + - @ characters, because data may predate these checks.
