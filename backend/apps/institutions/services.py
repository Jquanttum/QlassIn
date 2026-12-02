from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError

from apps.core.exceptions import ApiConflict

from .models import Department, Institution, Membership


def normalise_name(value):
    """Trim and collapse whitespace so 'University  of Ghana ' equals 'University of Ghana'."""
    return " ".join((value or "").split())


def make_institution_code(name, *, personal=False):
    base = slugify(name).replace("_", "-").strip("-")[:30] or "workspace"
    if personal:
        base = f"personal-{base}"[:30].strip("-")
    code, n = base, 2
    while Institution.objects.filter(code=code).exists():
        suffix = f"-{n}"
        code = f"{base[: 40 - len(suffix)]}{suffix}"
        n += 1
    return code


def find_institution_by_name(name):
    return Institution.objects.filter(
        kind=Institution.Kind.INSTITUTION, name__iexact=name
    ).first()


def find_department_by_name(institution, name):
    return Department.objects.filter(institution=institution, name__iexact=name).first()


def _duplicate(kind, existing):
    label = "An institution" if kind == "institution" else "A department"
    return ApiConflict(
        "duplicate_name",
        f"{label} with that name already exists. Please select it from the list.",
        {"kind": kind, "existing_id": str(existing.pk)},
    )


def _resolve_institution(user, institution_id, new_institution):
    """Return (institution, created). Existing institutions are selected, never duplicated."""
    if institution_id is not None:
        institution = Institution.objects.filter(
            pk=institution_id, is_active=True, kind=Institution.Kind.INSTITUTION
        ).first()
        if institution is None:
            raise ValidationError(
                {"institution_id": ["We could not find that institution. Search again and pick one from the list."]}
            )
        return institution, False

    name = normalise_name(new_institution["name"])
    existing = find_institution_by_name(name)
    if existing:
        raise _duplicate("institution", existing)
    try:
        with transaction.atomic():
            institution = Institution.objects.create(
                name=name,
                code=make_institution_code(name),
                timezone=new_institution["timezone"],
                created_by=user,
            )
    except IntegrityError:
        existing = find_institution_by_name(name)
        if existing:
            raise _duplicate("institution", existing)
        raise
    return institution, True


def _resolve_department(user, institution, department_id, new_department):
    if department_id is not None:
        department = Department.objects.filter(
            pk=department_id, institution=institution, is_active=True
        ).first()
        if department is None:
            raise ValidationError(
                {"department_id": ["That department is not part of the chosen institution."]}
            )
        return department

    name = normalise_name(new_department["name"])
    existing = find_department_by_name(institution, name)
    if existing:
        raise _duplicate("department", existing)
    try:
        with transaction.atomic():
            return Department.objects.create(institution=institution, name=name, created_by=user)
    except IntegrityError:
        existing = find_department_by_name(institution, name)
        if existing:
            raise _duplicate("department", existing)
        raise


@transaction.atomic
def register_lecturer(
    *,
    full_name,
    email,
    password,
    mode,
    institution_id=None,
    new_institution=None,
    department_id=None,
    new_department=None,
):
    """Create a lecturer account and place it in an institution, all or nothing."""
    user_model = get_user_model()
    full_name = normalise_name(full_name)
    email = email.strip().lower()

    if user_model.objects.filter(email__iexact=email).exists():
        raise ValidationError(
            {"email": ["An account with this email already exists. Try signing in instead."]}
        )

    candidate = user_model(username=email, email=email, full_name=full_name)
    try:
        validate_password(password, user=candidate)
    except DjangoValidationError as exc:
        raise ValidationError({"password": list(exc.messages)})

    try:
        with transaction.atomic():
            user = user_model.objects.create_user(
                username=email, password=password, email=email, full_name=full_name
            )
    except IntegrityError:
        raise ValidationError(
            {"email": ["An account with this email already exists. Try signing in instead."]}
        )

    if mode == "personal":
        workspace = Institution.objects.create(
            name=f"{full_name}'s workspace",
            code=make_institution_code(full_name, personal=True),
            kind=Institution.Kind.PERSONAL,
            created_by=user,
        )
        Membership.objects.create(user=user, institution=workspace, role=Membership.Role.LECTURER)
        return user

    institution, created = _resolve_institution(user, institution_id, new_institution)
    department = _resolve_department(user, institution, department_id, new_department)

    Membership.objects.create(
        user=user, institution=institution, role=Membership.Role.LECTURER, department=department
    )
    if created:
        # Whoever founds a self-declared institution becomes its first administrator.
        Membership.objects.create(
            user=user,
            institution=institution,
            role=Membership.Role.INSTITUTION_ADMIN,
            department=department,
        )
    return user
