import pytest
from django.core.cache import cache

from apps.accounts.throttles import LoginIpThrottle
from apps.core.throttles import SearchIpThrottle
from tests.helpers import client_for, csrf_client

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


def test_login_ip_throttle_ignores_a_spoofed_forwarded_for_header(monkeypatch):
    monkeypatch.setitem(LoginIpThrottle.THROTTLE_RATES, "login_ip", "2/min")
    client = csrf_client()
    statuses = []
    for n in range(3):
        response = client.post(
            "/api/v1/auth/login/",
            {"email": f"user{n}@example.com", "password": "Whatever-1"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"10.0.0.{n}",
        )
        statuses.append(response.status_code)
    assert statuses == [401, 401, 429]


def test_search_throttle_ignores_a_spoofed_forwarded_for_header(monkeypatch):
    monkeypatch.setitem(SearchIpThrottle.THROTTLE_RATES, "search_ip", "2/min")
    client = client_for()
    statuses = [
        client.get(
            "/api/v1/institutions/search/", {"q": "ghana"}, HTTP_X_FORWARDED_FOR=f"10.0.0.{n}"
        ).status_code
        for n in range(3)
    ]
    assert statuses == [200, 200, 429]
