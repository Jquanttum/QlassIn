import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.throttles import LoginAccountThrottle, LoginIpThrottle
from apps.institutions.models import Institution, Membership

User = get_user_model()
pytestmark = pytest.mark.django_db

PASSWORD = "Correct-horse-battery-9"
LOGIN = "/api/v1/auth/login/"
LOGOUT = "/api/v1/auth/logout/"
ME = "/api/v1/auth/me/"
CSRF = "/api/v1/auth/csrf/"


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def uni_a():
    return Institution.objects.create(name="University A", code="uni-a")


def make_user(username, email, institution=None, role=Membership.Role.LECTURER, **extra):
    user = User.objects.create_user(
        username, password=PASSWORD, email=email, full_name=username, **extra
    )
    if institution is not None:
        member_id = "10001" if role == Membership.Role.STUDENT else ""
        Membership.objects.create(
            user=user, institution=institution, role=role, member_id=member_id
        )
    return user


def csrf_client():
    """A client that enforces CSRF, like a real browser session would."""
    client = APIClient(enforce_csrf_checks=True)
    client.get(CSRF)
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    return client


def login(client, email="lect@example.com", password=PASSWORD):
    response = client.post(LOGIN, {"email": email, "password": password}, format="json")
    if response.status_code == 200:
        # Django rotates the CSRF token on login, so a browser must re-read the cookie.
        client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    return response


def test_csrf_endpoint_sets_cookie():
    client = APIClient()
    response = client.get(CSRF)
    assert response.status_code == 200
    assert "csrftoken" in client.cookies


def test_login_succeeds_and_me_returns_memberships(uni_a):
    user = make_user("lect", "lect@example.com", uni_a)
    client = csrf_client()
    response = login(client)
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["email"] == "lect@example.com"
    assert body["memberships"][0]["role"] == "lecturer"
    assert body["memberships"][0]["institution"]["code"] == "uni-a"

    me = client.get(ME)
    assert me.status_code == 200
    assert me.json()["user"]["id"] == str(user.pk)


def test_login_email_is_case_insensitive(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    assert login(csrf_client(), email="  LECT@Example.COM ").status_code == 200


def test_session_cookie_is_http_only(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    response = login(csrf_client())
    assert response.cookies["sessionid"]["httponly"]


def test_login_without_csrf_token_is_forbidden(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    client = APIClient(enforce_csrf_checks=True)
    response = login(client)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_failed"


def test_wrong_password_and_unknown_email_look_identical(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    wrong_password = login(csrf_client(), password="Not-the-password-1")
    unknown_email = login(csrf_client(), email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()
    assert wrong_password.json()["error"]["code"] == "invalid_credentials"


def test_inactive_user_cannot_log_in(uni_a):
    make_user("lect", "lect@example.com", uni_a, is_active=False)
    assert login(csrf_client()).status_code == 401


def test_inactive_membership_cannot_log_in(uni_a):
    user = make_user("lect", "lect@example.com", uni_a)
    Membership.objects.filter(user=user).update(is_active=False)
    assert login(csrf_client()).status_code == 401


def test_user_in_inactive_institution_cannot_log_in(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    Institution.objects.filter(pk=uni_a.pk).update(is_active=False)
    assert login(csrf_client()).status_code == 401


def test_student_only_user_cannot_use_staff_login(uni_a):
    make_user("stu", "lect@example.com", uni_a, role=Membership.Role.STUDENT)
    assert login(csrf_client()).status_code == 401


def test_user_without_any_membership_cannot_log_in():
    make_user("lect", "lect@example.com")
    assert login(csrf_client()).status_code == 401


def test_platform_superuser_without_membership_cannot_use_api_login():
    User.objects.create_superuser(
        "root", password=PASSWORD, email="lect@example.com", full_name="Root"
    )
    assert login(csrf_client()).status_code == 401


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "lect@example.com"},
        {"password": PASSWORD},
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "lect@example.com", "password": "x" * 129},
    ],
)
def test_login_validation_errors(payload):
    response = csrf_client().post(LOGIN, payload, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"


def test_login_with_json_list_body_is_rejected_cleanly():
    response = csrf_client().post(LOGIN, [], format="json")
    assert response.status_code == 400


def test_me_requires_login():
    response = APIClient().get(ME)
    assert response.status_code in (401, 403)
    assert response.json()["error"]["code"] == "not_authenticated"


def test_logout_ends_the_session(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    client = csrf_client()
    login(client)
    assert client.get(ME).status_code == 200
    assert client.post(LOGOUT).status_code == 204
    assert client.get(ME).status_code in (401, 403)


def test_logout_requires_csrf_token(uni_a):
    make_user("lect", "lect@example.com", uni_a)
    client = csrf_client()
    login(client)
    client.credentials()  # drop the CSRF header
    response = client.post(LOGOUT)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_failed"


def test_account_throttle_blocks_repeated_attempts_even_with_right_password(
    uni_a, monkeypatch
):
    monkeypatch.setitem(LoginAccountThrottle.THROTTLE_RATES, "login_account", "3/min")
    make_user("lect", "lect@example.com", uni_a)
    client = csrf_client()
    for _ in range(3):
        assert login(client, password="Wrong-password-1").status_code == 401
    blocked = login(client)  # correct password, but the account is throttled
    assert blocked.status_code == 429
    error = blocked.json()["error"]
    assert error["code"] == "rate_limited"
    assert error["retry_after_seconds"] > 0


def test_ip_throttle_blocks_many_emails_from_one_address(monkeypatch):
    monkeypatch.setitem(LoginIpThrottle.THROTTLE_RATES, "login_ip", "2/min")
    client = csrf_client()
    assert login(client, email="a@example.com").status_code == 401
    assert login(client, email="b@example.com").status_code == 401
    assert login(client, email="c@example.com").status_code == 429
