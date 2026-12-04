import csv
import io
import logging
import re

from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

from apps.core.exceptions import ApiConflict

from .access import courses_for
from .models import Course, CourseAssignment, RosterEntry

audit_log = logging.getLogger("qlassin.audit")

MAX_FILE_BYTES = 1_000_000
MAX_ROWS = 2000
MAX_REPORTED_ERRORS = 100

_INDEX_PATTERN = re.compile(r"^[A-Z0-9][A-Z0-9/._-]*$")
_YEAR_PATTERN = re.compile(r"^(\d{4})\s*[/-]\s*(\d{4})$")
_UNSAFE_NAME_START = ("=", "+", "-", "@")

INDEX_HEADERS = {"index_number", "index_no", "index", "indexnumber", "student_id", "student_number", "student_index", "id"}
NAME_HEADERS = {"full_name", "name", "student_name", "fullname", "student"}


# ---------- small validators (shared by the API and the CSV import) ----------

def normalise_code(value):
    return " ".join((value or "").split()).upper()


def normalise_section(value):
    return " ".join((value or "").split()).upper()


def normalise_index(value):
    return "".join((value or "").split()).upper()


def check_index(value):
    """Return (clean_index, error). Letters, digits and / . _ - only, so it can never be a formula."""
    index = normalise_index(value)
    if not index:
        return None, "The index number is missing."
    if len(index) > 64 or not _INDEX_PATTERN.match(index):
        return None, "The index number may only use letters, digits and / . _ - (up to 64 characters)."
    return index, None


def check_name(value):
    """Return (clean_name, error). Names that spreadsheets would treat as formulas are refused."""
    name = " ".join((value or "").split())
    if len(name) < 2:
        return None, "The name is missing or too short."
    if len(name) > 150:
        return None, "The name is too long (150 characters at most)."
    if name.startswith(_UNSAFE_NAME_START):
        return None, "A name cannot start with = + - or @."
    return name, None


def normalise_academic_year(value):
    """'2026-2027' and '2026 / 2027' become '2026/2027'. Raises ValueError if it is not a real year pair."""
    match = _YEAR_PATTERN.match((value or "").strip())
    if not match:
        raise ValueError("Use the form 2026/2027.")
    first, second = int(match.group(1)), int(match.group(2))
    if second != first + 1 or not 2000 <= first <= 2100:
        raise ValueError("Use two consecutive years, for example 2026/2027.")
    return f"{first}/{second}"


# ---------- courses ----------

def _duplicate_course(user, existing):
    details = {"existing_id": str(existing.pk)} if courses_for(user).filter(pk=existing.pk).exists() else None
    return ApiConflict(
        "duplicate_course",
        "A class with that code, year, semester and section already exists. "
        "If you teach a different group, add a section such as A or B.",
        details,
    )


def _find_offering(institution, code, section, academic_year, semester):
    return Course.objects.filter(
        institution=institution,
        code__iexact=code,
        section__iexact=section,
        academic_year=academic_year,
        semester=semester,
    ).first()


def create_course(*, user, institution, department, code, title, academic_year, semester, section):
    code, section = normalise_code(code), normalise_section(section)
    title = " ".join(title.split())
    existing = _find_offering(institution, code, section, academic_year, semester)
    if existing:
        raise _duplicate_course(user, existing)

    with transaction.atomic():
        try:
            with transaction.atomic():
                course = Course.objects.create(
                    institution=institution,
                    department=department,
                    code=code,
                    title=title,
                    academic_year=academic_year,
                    semester=semester,
                    section=section,
                    created_by=user,
                )
        except IntegrityError:
            existing = _find_offering(institution, code, section, academic_year, semester)
            if existing:
                raise _duplicate_course(user, existing)
            raise
        CourseAssignment.objects.create(course=course, user=user)

    audit_log.info("Course created course_id=%s by user_id=%s", course.pk, user.pk)
    return course


def require_open_course(course):
    if not course.is_active:
        raise ApiConflict("course_archived", "This class is archived. Re-open it before changing its roster.")


# ---------- roster ----------

def add_roster_entry(*, course, user, index_number, full_name):
    """Add one student. Re-adding a removed student reactivates them. Returns the entry."""
    require_open_course(course)
    index, index_error = check_index(index_number)
    name, name_error = check_name(full_name)
    problems = {}
    if index_error:
        problems["index_number"] = [index_error]
    if name_error:
        problems["full_name"] = [name_error]
    if problems:
        raise ValidationError(problems)

    entry = RosterEntry.objects.filter(course=course, index_number=index).first()
    if entry and entry.is_active:
        raise ApiConflict("already_on_roster", "That index number is already on this class list.")
    if entry:
        entry.is_active, entry.full_name = True, name
        entry.save(update_fields=["is_active", "full_name", "updated_at"])
    else:
        entry = RosterEntry.objects.create(
            course=course, index_number=index, full_name=name, created_by=user
        )
    audit_log.info("Roster entry added course_id=%s by user_id=%s", course.pk, user.pk)
    return entry


def remove_roster_entry(*, course, entry, user):
    require_open_course(course)
    if entry.is_active:
        entry.is_active = False
        entry.save(update_fields=["is_active", "updated_at"])
        audit_log.info("Roster entry removed course_id=%s by user_id=%s", course.pk, user.pk)


def _header_key(header):
    return re.sub(r"[^a-z0-9]+", "_", (header or "").strip().lower()).strip("_")


def _decode(raw):
    if b"\x00" in raw:
        raise ValueError
    for encoding in ("utf-8-sig", "cp1252"):  # cp1252 is what many Excel exports use
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ValueError


def import_roster(*, course, user, raw):
    """Add students from CSV bytes. Good rows are saved, bad rows are reported, nothing is duplicated."""
    require_open_course(course)
    if len(raw) > MAX_FILE_BYTES:
        raise ValidationError({"file": ["That file is too large (1 MB at most)."]})
    try:
        text = _decode(raw)
    except ValueError:
        raise ValidationError({"file": ["That does not look like a CSV text file."]})

    lines = text.splitlines()
    first_line = next((line for line in lines if line.strip()), "")
    delimiter = ";" if first_line.count(";") > first_line.count(",") else ("\t" if first_line.count("\t") > first_line.count(",") else ",")

    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    header = next((row for row in reader if any(cell.strip() for cell in row)), None)
    keys = [_header_key(cell) for cell in header or []]
    index_col = next((i for i, key in enumerate(keys) if key in INDEX_HEADERS), None)
    name_col = next((i for i, key in enumerate(keys) if key in NAME_HEADERS), None)
    if index_col is None or name_col is None:
        raise ValidationError(
            {"file": ["The first row must have two columns: index_number and full_name."]}
        )

    errors, rows, seen = [], [], {}
    for row in reader:
        if not any(cell.strip() for cell in row):
            continue
        if len(rows) + len(errors) >= MAX_ROWS:
            raise ValidationError({"file": [f"That file has more than {MAX_ROWS} rows. Split it into smaller files."]})
        number = reader.line_num
        cells = row + [""] * (max(index_col, name_col) + 1 - len(row))
        index, index_error = check_index(cells[index_col])
        name, name_error = check_name(cells[name_col])
        problem = index_error or name_error
        if not problem and index in seen:
            problem = f"This index number is repeated (first on row {seen[index]})."
        if problem:
            errors.append({"row": number, "message": problem})
            continue
        seen[index] = number
        rows.append((index, name))

    added = reactivated = skipped = 0
    with transaction.atomic():
        existing = {
            e.index_number: e
            for e in RosterEntry.objects.filter(course=course, index_number__in=[i for i, _ in rows])
        }
        to_create, to_reactivate = [], []
        for index, name in rows:
            entry = existing.get(index)
            if entry is None:
                to_create.append(RosterEntry(course=course, index_number=index, full_name=name, created_by=user))
            elif entry.is_active:
                skipped += 1
            else:
                entry.is_active, entry.full_name = True, name
                to_reactivate.append(entry)
        RosterEntry.objects.bulk_create(to_create)
        if to_reactivate:
            RosterEntry.objects.bulk_update(to_reactivate, ["is_active", "full_name", "updated_at"])
        added, reactivated = len(to_create), len(to_reactivate)

    audit_log.info(
        "Roster imported course_id=%s by user_id=%s added=%s reactivated=%s skipped=%s errors=%s",
        course.pk, user.pk, added, reactivated, skipped, len(errors),
    )
    return {
        "added": added,
        "reactivated": reactivated,
        "skipped_existing": skipped,
        "error_count": len(errors),
        "errors": errors[:MAX_REPORTED_ERRORS],
    }
