import pytest
from django.db import OperationalError
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_health_is_public_and_reports_ok():
    response = APIClient().get("/api/v1/health/")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_health_rejects_unsafe_methods():
    response = APIClient().post("/api/v1/health/")
    assert response.status_code == 405


def test_health_reports_database_failure_without_leaking_details(monkeypatch):
    from apps.core import views

    def boom():
        raise OperationalError("secret connection detail")

    monkeypatch.setattr(views, "check_database", boom)
    response = APIClient().get("/api/v1/health/")
    assert response.status_code == 503
    body = response.json()
    assert body["database"] == "unavailable"
    assert "secret" not in str(body)
