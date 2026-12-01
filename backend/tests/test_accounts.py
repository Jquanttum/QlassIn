import uuid

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction

User = get_user_model()
pytestmark = pytest.mark.django_db


def test_create_user_hashes_password_with_argon2():
    user = User.objects.create_user("stu-001", password="S3cure-pass-phrase!")
    assert user.password.startswith("argon2$")
    assert user.check_password("S3cure-pass-phrase!")
    assert not user.check_password("wrong")


def test_username_is_required():
    with pytest.raises(ValueError):
        User.objects.create_user("", password="x")


def test_email_is_normalised_to_lowercase():
    user = User.objects.create_user("lect-001", password="x", email="  Dr.Boateng@Example.COM ")
    assert user.email == "dr.boateng@example.com"


def test_duplicate_email_is_rejected_case_insensitively():
    User.objects.create_user("a", password="x", email="same@example.com")
    with pytest.raises(IntegrityError):
        with transaction.atomic():
            User.objects.create_user("b", password="x", email="SAME@example.com")


def test_many_users_may_have_no_email():
    User.objects.create_user("a", password="x")
    User.objects.create_user("b", password="x")
    assert User.objects.filter(email="").count() == 2


def test_superuser_flags():
    admin = User.objects.create_superuser("root", password="x", full_name="Root")
    assert admin.is_staff and admin.is_superuser


def test_new_users_are_not_privileged():
    user = User.objects.create_user("a", password="x")
    assert not user.is_staff and not user.is_superuser


def test_primary_key_is_a_uuid():
    user = User.objects.create_user("a", password="x")
    assert isinstance(user.pk, uuid.UUID)
