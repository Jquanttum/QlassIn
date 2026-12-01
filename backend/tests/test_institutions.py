import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.institutions.models import Institution, Membership

User = get_user_model()
pytestmark = pytest.mark.django_db


@pytest.fixture
def uni_a():
    return Institution.objects.create(name="University A", code="uni-a", timezone="Africa/Accra")


@pytest.fixture
def uni_b():
    return Institution.objects.create(name="University B", code="uni-b")


@pytest.fixture
def make_user():
    def _make(username):
        return User.objects.create_user(username, password="x", full_name=username)
    return _make


def test_invalid_timezone_is_rejected():
    with pytest.raises(ValidationError):
        Institution(name="X", code="x-inst", timezone="Mars/Olympus").full_clean()


def test_bad_code_format_is_rejected():
    with pytest.raises(ValidationError):
        Institution(name="X", code="Bad Code").full_clean()


def test_database_enforces_lowercase_codes():
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Institution.objects.create(name="X", code="UPPER")


def test_institution_code_must_be_unique(uni_a):
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Institution.objects.create(name="Copy", code="uni-a")


def test_student_membership_requires_member_id(uni_a, make_user):
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Membership.objects.create(
                user=make_user("s1"), institution=uni_a, role=Membership.Role.STUDENT
            )


def test_lecturer_membership_does_not_need_member_id(uni_a, make_user):
    m = Membership.objects.create(
        user=make_user("l1"), institution=uni_a, role=Membership.Role.LECTURER
    )
    assert m.member_id == ""


def test_same_member_id_is_allowed_in_different_institutions(uni_a, uni_b, make_user):
    Membership.objects.create(
        user=make_user("s1"), institution=uni_a, role=Membership.Role.STUDENT, member_id="10001"
    )
    Membership.objects.create(
        user=make_user("s2"), institution=uni_b, role=Membership.Role.STUDENT, member_id="10001"
    )
    assert Membership.objects.filter(member_id="10001").count() == 2


def test_duplicate_member_id_in_one_institution_is_rejected(uni_a, make_user):
    Membership.objects.create(
        user=make_user("s1"), institution=uni_a, role=Membership.Role.STUDENT, member_id="10001"
    )
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Membership.objects.create(
                user=make_user("s2"), institution=uni_a, role=Membership.Role.STUDENT, member_id="10001"
            )


def test_duplicate_user_role_in_one_institution_is_rejected(uni_a, make_user):
    user = make_user("l1")
    Membership.objects.create(user=user, institution=uni_a, role=Membership.Role.LECTURER)
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Membership.objects.create(user=user, institution=uni_a, role=Membership.Role.LECTURER)


def test_institution_with_members_cannot_be_deleted(uni_a, make_user):
    Membership.objects.create(
        user=make_user("l1"), institution=uni_a, role=Membership.Role.LECTURER
    )
    with pytest.raises(ProtectedError):
        uni_a.delete()
