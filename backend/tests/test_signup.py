import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache

from apps.core.throttles import SignupIpThrottle
from apps.institutions import services
from apps.institutions.models import Department, Institution, Membership
from tests.helpers import PASSWORD, csrf_client, make_member

User = get_user_model()
pytestmark = pytest.mark.django_db

SIGNUP = "/api/v1/auth/signup/lecturer/"
ME = "/api/v1/auth/me/"


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def uni():
    return Institution.objects.create(name="University of Ghana", code="university-of-ghana")


@pytest.fixture
def physics(uni):
    return Department.objects.create(institution=uni, name="Physics")


def payload(**overrides):
    data = {
        "full_name": "Ama Mensah",
        "email": "ama@example.com",
        "password": PASSWORD,
        "mode": "institution",
    }
    data.update(overrides)
    return data


def post(data, client=None):
    client = client or csrf_client()
    return client.post(SIGNUP, data, format="json"), client


def test_joining_an_existing_institution_and_department(uni, physics):
    response, client = post(payload(institution_id=str(uni.pk), department_id=str(physics.pk)))
    assert response.status_code == 201
    body = response.json()
    assert [m["role"] for m in body["memberships"]] == ["lecturer"]
    membership = body["memberships"][0]
    assert membership["institution"]["name"] == "University of Ghana"
    assert membership["department"]["name"] == "Physics"
    assert membership["verified"] is False
    assert Institution.objects.count() == 1  # nothing was duplicated

    me = client.get(ME)  # signup signs the new lecturer in
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "ama@example.com"


def test_creating_a_new_institution_and_department_makes_the_founder_admin():
    response, _ = post(
        payload(
            new_institution={"name": "  Ashesi   University ", "timezone": "Africa/Accra"},
            new_department={"name": "Computer Science"},
        )
    )
    assert response.status_code == 201
    institution = Institution.objects.get(name="Ashesi University")
    assert institution.code == "ashesi-university"
    assert institution.timezone == "Africa/Accra"
    assert institution.verification == Institution.Verification.SELF_DECLARED
    user = User.objects.get(email="ama@example.com")
    assert institution.created_by == user
    roles = set(Membership.objects.filter(user=user, institution=institution).values_list("role", flat=True))
    assert roles == {"lecturer", "institution_admin"}
    assert Department.objects.get(institution=institution).name == "Computer Science"


def test_selecting_an_institution_grants_no_admin_rights(uni, physics):
    post(payload(institution_id=str(uni.pk), department_id=str(physics.pk)))
    user = User.objects.get(email="ama@example.com")
    assert not Membership.objects.filter(user=user, role="institution_admin").exists()


def test_a_new_department_can_be_added_to_an_existing_institution(uni):
    response, _ = post(payload(institution_id=str(uni.pk), new_department={"name": "Statistics"}))
    assert response.status_code == 201
    assert Department.objects.filter(institution=uni, name="Statistics").exists()


def test_personal_workspace_mode():
    response, _ = post(payload(mode="personal"))
    assert response.status_code == 201
    workspace = Institution.objects.get()
    assert workspace.kind == Institution.Kind.PERSONAL
    assert workspace.name == "Ama Mensah's workspace"
    assert workspace.code.startswith("personal-ama-mensah")
    memberships = response.json()["memberships"]
    assert [m["role"] for m in memberships] == ["lecturer"]


def test_personal_mode_rejects_institution_fields(uni):
    response, _ = post(payload(mode="personal", institution_id=str(uni.pk)))
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"


def test_duplicate_institution_name_points_to_the_existing_one(uni):
    response, _ = post(
        payload(
            new_institution={"name": "  university   OF ghana "},
            new_department={"name": "Physics"},
        )
    )
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "duplicate_name"
    assert error["details"] == {"kind": "institution", "existing_id": str(uni.pk)}
    assert not User.objects.filter(email="ama@example.com").exists()  # all or nothing
    assert Institution.objects.count() == 1


def test_duplicate_department_name_points_to_the_existing_one(uni, physics):
    response, _ = post(payload(institution_id=str(uni.pk), new_department={"name": " PHYSICS "}))
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["details"] == {"kind": "department", "existing_id": str(physics.pk)}
    assert not User.objects.filter(email="ama@example.com").exists()


def test_the_same_department_name_is_allowed_in_different_institutions(uni):
    other = Institution.objects.create(name="Other University", code="other-university")
    Department.objects.create(institution=other, name="Physics")
    response, _ = post(payload(institution_id=str(uni.pk), new_department={"name": "Physics"}))
    assert response.status_code == 201


def test_email_already_registered_is_reported_without_creating_anything(uni, physics):
    make_member(uni, "lecturer", "ama@example.com")
    response, _ = post(
        payload(email="AMA@example.com", institution_id=str(uni.pk), department_id=str(physics.pk))
    )
    assert response.status_code == 400
    assert "email" in response.json()["error"]["details"]
    assert User.objects.count() == 1


@pytest.mark.parametrize("password", ["short1!", "12345678", "password", "ama@example.com"])
def test_weak_passwords_are_rejected(uni, physics, password):
    response, _ = post(
        payload(password=password, institution_id=str(uni.pk), department_id=str(physics.pk))
    )
    assert response.status_code == 400
    assert "password" in response.json()["error"]["details"]
    assert not User.objects.filter(email="ama@example.com").exists()


def test_invalid_timezone_is_rejected():
    response, _ = post(
        payload(
            new_institution={"name": "Ashesi University", "timezone": "Mars/Olympus"},
            new_department={"name": "Computer Science"},
        )
    )
    assert response.status_code == 400
    assert not Institution.objects.exists()


def test_unknown_inactive_or_personal_institutions_cannot_be_selected(uni, physics):
    import uuid

    personal = Institution.objects.create(
        name="Kofi's workspace", code="personal-kofi", kind=Institution.Kind.PERSONAL
    )
    Institution.objects.filter(pk=uni.pk).update(is_active=False)
    for institution_id in (uuid.uuid4(), uni.pk, personal.pk):
        response, _ = post(
            payload(institution_id=str(institution_id), department_id=str(physics.pk))
        )
        assert response.status_code == 400
        assert "institution_id" in response.json()["error"]["details"]
    assert not User.objects.filter(email="ama@example.com").exists()


def test_a_department_from_another_institution_is_refused(uni):
    other = Institution.objects.create(name="Other University", code="other-university")
    foreign = Department.objects.create(institution=other, name="Law")
    response, _ = post(payload(institution_id=str(uni.pk), department_id=str(foreign.pk)))
    assert response.status_code == 400
    assert "department_id" in response.json()["error"]["details"]
    assert not Membership.objects.exists()


@pytest.mark.parametrize(
    "extra",
    [
        {},  # neither institution nor department
        {"new_department": {"name": "Physics"}},  # no institution
        {"new_institution": {"name": "Ashesi University"}},  # no department
    ],
)
def test_incomplete_institution_choices_are_rejected(extra):
    response, _ = post(payload(**extra))
    assert response.status_code == 400


def test_choosing_both_an_existing_and_a_new_institution_is_rejected(uni, physics):
    response, _ = post(
        payload(
            institution_id=str(uni.pk),
            new_institution={"name": "Ashesi University"},
            department_id=str(physics.pk),
        )
    )
    assert response.status_code == 400


def test_a_new_institution_cannot_use_an_existing_department(physics):
    response, _ = post(
        payload(new_institution={"name": "Ashesi University"}, department_id=str(physics.pk))
    )
    assert response.status_code == 400


def test_signup_requires_a_csrf_token(uni, physics):
    from rest_framework.test import APIClient

    response = APIClient(enforce_csrf_checks=True).post(
        SIGNUP, payload(institution_id=str(uni.pk), department_id=str(physics.pk)), format="json"
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_failed"


def test_signup_is_throttled(uni, physics, monkeypatch):
    monkeypatch.setitem(SignupIpThrottle.THROTTLE_RATES, "signup_ip", "2/hour")
    client = csrf_client()
    for n in range(2):
        data = payload(
            email=f"user{n}@example.com", institution_id=str(uni.pk), department_id=str(physics.pk)
        )
        assert client.post(SIGNUP, data, format="json").status_code == 201
        client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    blocked = client.post(
        SIGNUP,
        payload(email="user9@example.com", institution_id=str(uni.pk), department_id=str(physics.pk)),
        format="json",
    )
    assert blocked.status_code == 429


def test_a_failure_part_way_leaves_nothing_behind(uni, monkeypatch):
    def explode(*args, **kwargs):
        raise RuntimeError("database went away")

    monkeypatch.setattr(services, "_resolve_department", explode)
    with pytest.raises(RuntimeError):
        services.register_lecturer(
            full_name="Ama Mensah",
            email="ama@example.com",
            password=PASSWORD,
            mode="institution",
            institution_id=uni.pk,
            new_department={"name": "Physics"},
        )
    assert not User.objects.filter(email="ama@example.com").exists()
    assert not Membership.objects.exists()


def test_institution_codes_stay_unique():
    first = services.make_institution_code("St. Mary's University")
    Institution.objects.create(name="St Marys University", code=first)
    second = services.make_institution_code("St. Mary's University")
    assert first != second and second.startswith(first)


def test_membership_department_must_belong_to_the_same_institution(uni):
    from django.core.exceptions import ValidationError

    other = Institution.objects.create(name="Other University", code="other-university")
    foreign = Department.objects.create(institution=other, name="Law")
    user = make_member(uni, "lecturer", "x@example.com")
    membership = Membership(user=user, institution=uni, role="institution_admin", department=foreign)
    with pytest.raises(ValidationError):
        membership.full_clean()
