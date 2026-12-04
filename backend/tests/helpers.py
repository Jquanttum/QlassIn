from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from rest_framework.test import APIClient

from apps.institutions.models import Membership

PASSWORD = "Correct-horse-battery-9"
CSRF = "/api/v1/auth/csrf/"


_hashed_password = None


def _fast_password_hash():
    """Hash PASSWORD once and reuse it, because Argon2 is deliberately slow."""
    global _hashed_password
    if _hashed_password is None:
        _hashed_password = make_password(PASSWORD)
    return _hashed_password


def make_member(institution, role, email, *, department=None, member_id="", full_name=None):
    """Create a user with one membership. Students get a member_id automatically."""
    user = get_user_model()(
        username=email, email=email, full_name=full_name or email.split("@")[0]
    )
    user.password = _fast_password_hash()
    user.save()
    if role == Membership.Role.STUDENT and not member_id:
        member_id = f"id-{email.split('@')[0]}"
    Membership.objects.create(
        user=user, institution=institution, role=role, department=department, member_id=member_id
    )
    return user


def client_for(user=None):
    """A client signed in as the user (or anonymous). Bypasses CSRF on purpose."""
    client = APIClient()
    if user is not None:
        client.force_authenticate(user)
    return client


def csrf_client():
    """An anonymous client that enforces CSRF, like a real browser."""
    client = APIClient(enforce_csrf_checks=True)
    client.get(CSRF)
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    return client


def make_course(institution, department, *assigned_users, code="PHY101", **overrides):
    """Create a course and assign the given users to it."""
    from apps.courses.models import Course, CourseAssignment

    fields = {"title": "Mechanics", "academic_year": "2026/2027", "semester": "first"}
    fields.update(overrides)
    course = Course.objects.create(institution=institution, department=department, code=code, **fields)
    for user in assigned_users:
        CourseAssignment.objects.create(course=course, user=user)
    return course


def make_roster_entry(course, index="10001", name="Student One"):
    from apps.courses.models import RosterEntry

    return RosterEntry.objects.create(course=course, index_number=index, full_name=name)
