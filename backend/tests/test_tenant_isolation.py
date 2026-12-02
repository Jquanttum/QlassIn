"""Adversarial tests: can a user reach another institution's data by changing ids?"""

import uuid

import pytest

from apps.institutions.access import (
    ADMIN_ROLES,
    get_institution_or_404,
    institutions_for,
    require_role,
    scope_to_user,
)
from apps.institutions.models import Department, Institution, Membership
from tests.helpers import client_for, make_member

pytestmark = pytest.mark.django_db

LECTURER = Membership.Role.LECTURER
STUDENT = Membership.Role.STUDENT
ADMIN = Membership.Role.INSTITUTION_ADMIN


@pytest.fixture
def world():
    """Two institutions, each with an admin, a lecturer and a student."""
    a = Institution.objects.create(name="University A", code="uni-a")
    b = Institution.objects.create(name="University B", code="uni-b")
    dept_a = Department.objects.create(institution=a, name="Physics A")
    dept_b = Department.objects.create(institution=b, name="Physics B")
    people = {}
    for key, inst, dept in (("a", a, dept_a), ("b", b, dept_b)):
        people[f"admin_{key}"] = make_member(inst, ADMIN, f"admin_{key}@example.com", department=dept)
        people[f"lect_{key}"] = make_member(inst, LECTURER, f"lect_{key}@example.com", department=dept)
        people[f"stu_{key}"] = make_member(inst, STUDENT, f"stu_{key}@example.com", member_id="10001")
    people["outsider"] = make_member(
        Institution.objects.create(name="Elsewhere", code="elsewhere"), LECTURER, "outsider@example.com"
    )
    return {"a": a, "b": b, "dept_a": dept_a, "dept_b": dept_b, **people}


def detail(institution):
    return f"/api/v1/institutions/{institution.pk}/"


def members(institution):
    return f"/api/v1/institutions/{institution.pk}/members/"


# ---------- detail endpoint ----------

def test_members_can_read_their_own_institution(world):
    for key in ("admin_a", "lect_a", "stu_a"):
        response = client_for(world[key]).get(detail(world["a"]))
        assert response.status_code == 200
        assert response.json()["code"] == "uni-a"


def test_other_institutions_look_exactly_like_missing_ones(world):
    client = client_for(world["lect_a"])
    other = client.get(detail(world["b"]))
    missing = client.get(f"/api/v1/institutions/{uuid.uuid4()}/")
    assert other.status_code == missing.status_code == 404
    assert other.json() == missing.json()  # nothing reveals that B exists


def test_every_role_is_blocked_from_the_other_institution(world):
    for key in ("admin_a", "lect_a", "stu_a", "outsider"):
        assert client_for(world[key]).get(detail(world["b"])).status_code == 404
    for key in ("admin_b", "lect_b", "stu_b", "outsider"):
        assert client_for(world[key]).get(detail(world["a"])).status_code == 404


def test_anonymous_users_cannot_read_institution_details(world):
    response = client_for().get(detail(world["a"]))
    assert response.status_code in (401, 403)
    assert response.json()["error"]["code"] == "not_authenticated"


def test_inactive_membership_or_institution_closes_access(world):
    Membership.objects.filter(user=world["lect_a"]).update(is_active=False)
    assert client_for(world["lect_a"]).get(detail(world["a"])).status_code == 404

    Institution.objects.filter(pk=world["b"].pk).update(is_active=False)
    assert client_for(world["lect_b"]).get(detail(world["b"])).status_code == 404


def test_a_platform_superuser_has_no_tenant_access_through_the_api(world):
    from django.contrib.auth import get_user_model

    root = get_user_model().objects.create_superuser(
        "root", password="x", email="root@example.com", full_name="Root"
    )
    assert client_for(root).get(detail(world["a"])).status_code == 404


# ---------- members list ----------

def test_admin_sees_only_their_own_institutions_members(world):
    response = client_for(world["admin_a"]).get(members(world["a"]))
    assert response.status_code == 200
    emails = {m["email"] for m in response.json()["results"]}
    assert emails == {"admin_a@example.com", "lect_a@example.com", "stu_a@example.com"}


def test_admin_cannot_list_another_institutions_members(world):
    response = client_for(world["admin_a"]).get(members(world["b"]))
    assert response.status_code == 404
    assert "example.com" not in response.content.decode()


def test_search_cannot_be_used_to_reach_other_institutions(world):
    client = client_for(world["admin_a"])
    for term in ("admin_b", "lect_b@example.com", "stu_b", "Physics B"):
        response = client.get(members(world["a"]), {"q": term})
        assert response.status_code == 200
        assert response.json()["results"] == []
    same_student_number = client.get(members(world["a"]), {"q": "10001"})
    assert [m["email"] for m in same_student_number.json()["results"]] == ["stu_a@example.com"]


def test_lecturers_and_students_cannot_list_members_even_of_their_own_institution(world):
    for key in ("lect_a", "stu_a"):
        response = client_for(world[key]).get(members(world["a"]))
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "forbidden"
        assert "example.com" not in response.content.decode()


def test_admin_rights_do_not_carry_over_between_institutions(world):
    # Admin in A who is only a lecturer in B.
    Membership.objects.create(user=world["admin_a"], institution=world["b"], role=LECTURER)
    client = client_for(world["admin_a"])
    assert client.get(members(world["a"])).status_code == 200
    assert client.get(members(world["b"])).status_code == 403


def test_anonymous_users_cannot_list_members(world):
    assert client_for().get(members(world["a"])).status_code in (401, 403)


def test_members_list_is_paginated_and_capped(world):
    from django.contrib.auth import get_user_model

    # bulk_create skips password hashing, which keeps this test fast.
    users = get_user_model().objects.bulk_create(
        [
            get_user_model()(username=f"bulk{n:03d}@example.com", email=f"bulk{n:03d}@example.com", full_name=f"Bulk {n:03d}")
            for n in range(120)
        ]
    )
    Membership.objects.bulk_create(
        [Membership(user=u, institution=world["a"], role=LECTURER) for u in users]
    )
    client = client_for(world["admin_a"])
    first = client.get(members(world["a"])).json()
    assert first["count"] == 123 and len(first["results"]) == 50
    capped = client.get(members(world["a"]), {"limit": 100000}).json()
    assert len(capped["results"]) == 100


def test_member_records_never_include_password_data(world):
    body = client_for(world["admin_a"]).get(members(world["a"])).content.decode()
    assert "password" not in body.lower()


# ---------- helpers used by future endpoints ----------

def test_scope_to_user_keeps_only_the_users_institutions(world):
    scoped = scope_to_user(Department.objects.all(), world["lect_a"])
    assert list(scoped) == [world["dept_a"]]
    scoped_b = scope_to_user(Department.objects.all(), world["admin_b"], roles=ADMIN_ROLES)
    assert list(scoped_b) == [world["dept_b"]]


def test_scope_to_user_respects_roles_and_inactive_memberships(world):
    assert list(scope_to_user(Department.objects.all(), world["lect_a"], roles=ADMIN_ROLES)) == []
    Membership.objects.filter(user=world["admin_a"]).update(is_active=False)
    assert list(scope_to_user(Department.objects.all(), world["admin_a"])) == []


def test_scope_to_user_returns_nothing_for_anonymous_users(world):
    from django.contrib.auth.models import AnonymousUser

    assert not scope_to_user(Department.objects.all(), AnonymousUser()).exists()
    assert not institutions_for(AnonymousUser()).exists()


def test_a_user_in_two_institutions_sees_both_and_nothing_else(world):
    Membership.objects.create(user=world["lect_a"], institution=world["b"], role=LECTURER)
    ids = set(institutions_for(world["lect_a"]).values_list("code", flat=True))
    assert ids == {"uni-a", "uni-b"}
    assert not institutions_for(world["lect_a"]).filter(code="elsewhere").exists()


def test_get_institution_or_404_and_require_role_behave_as_documented(world):
    from rest_framework.exceptions import NotFound, PermissionDenied

    assert get_institution_or_404(world["lect_a"], world["a"].pk) == world["a"]
    with pytest.raises(NotFound):
        get_institution_or_404(world["lect_a"], world["b"].pk)
    with pytest.raises(PermissionDenied):
        require_role(world["lect_a"], world["a"], ADMIN_ROLES)
    require_role(world["admin_a"], world["a"], ADMIN_ROLES)  # no error


def test_me_only_lists_the_callers_own_memberships(world):
    body = client_for(world["lect_a"]).get("/api/v1/auth/me/").json()
    assert [m["institution"]["code"] for m in body["memberships"]] == ["uni-a"]
    assert body["memberships"][0]["department"]["name"] == "Physics A"
