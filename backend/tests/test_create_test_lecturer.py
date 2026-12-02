import pytest
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.services import authenticate_staff
from apps.institutions.models import Membership

User = get_user_model()
pytestmark = pytest.mark.django_db

PASSWORD = "Correct-horse-battery-9"


def feed_passwords(monkeypatch, *answers):
    queue = iter(answers)
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(queue))


def test_command_creates_a_lecturer_who_can_log_in(monkeypatch, settings):
    settings.DEBUG = True
    feed_passwords(monkeypatch, PASSWORD, PASSWORD)
    call_command("create_test_lecturer", email="Dr.Test@Example.com")
    user = User.objects.get(email="dr.test@example.com")
    assert Membership.objects.filter(user=user, role="lecturer").exists()
    assert authenticate_staff("dr.test@example.com", PASSWORD) == user


def test_command_refuses_outside_debug(settings):
    settings.DEBUG = False
    with pytest.raises(CommandError):
        call_command("create_test_lecturer", email="x@example.com")


def test_command_rejects_mismatched_passwords(monkeypatch, settings):
    settings.DEBUG = True
    feed_passwords(monkeypatch, PASSWORD, "something-else-entirely-1")
    with pytest.raises(CommandError):
        call_command("create_test_lecturer", email="x@example.com")
    assert not User.objects.filter(email="x@example.com").exists()


def test_command_rejects_weak_passwords(monkeypatch, settings):
    settings.DEBUG = True
    feed_passwords(monkeypatch, "12345678", "12345678")
    with pytest.raises(CommandError):
        call_command("create_test_lecturer", email="x@example.com")
    assert not User.objects.filter(email="x@example.com").exists()
