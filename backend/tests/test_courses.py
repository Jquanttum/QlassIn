import pytest

from apps.courses.models import Course, CourseAssignment
from apps.institutions.models import Department, Institution
from tests.helpers import client_for, make_course, make_member, make_roster_entry

pytestmark = pytest.mark.django_db

COURSES = "/api/v1/courses/"


@pytest.fixture
def uni():
    return Institution.objects.create(name="University of Ghana", code="ug")


@pytest.fixture
def physics(uni):
    return Department.objects.create(institution=uni, name="Physics")


@pytest.fixture
def lecturer(uni, physics):
    return make_member(uni, "lecturer", "ama@example.com", department=physics)


def payload(uni, physics=None, **overrides):
    data = {
        "institution_id": str(uni.pk),
        "code": "phy  101",
        "title": "Classical   Mechanics",
        "academic_year": "2026-2027",
        "semester": "first",
    }
    if physics is not None:
        data["department_id"] = str(physics.pk)
    data.update(overrides)
    return data


def create(user, data):
    return client_for(user).post(COURSES, data, format="json")


def test_a_lecturer_creates_a_course_and_is_assigned_to_it(uni, physics, lecturer):
    response = create(lecturer, payload(uni, physics))
    assert response.status_code == 201
    body = response.json()
    assert body["code"] == "PHY 101"
    assert body["title"] == "Classical Mechanics"
    assert body["academic_year"] == "2026/2027"
    assert body["semester"] == "first"
    assert body["section"] == ""
    assert body["roster_count"] == 0
    assert body["department"]["name"] == "Physics"
    assert body["institution"]["name"] == "University of Ghana"
    assert CourseAssignment.objects.filter(course_id=body["id"], user=lecturer).exists()

    listed = client_for(lecturer).get(COURSES).json()["results"]
    assert [c["id"] for c in listed] == [body["id"]]


def test_the_department_defaults_to_the_lecturers_own(uni, physics, lecturer):
    response = create(lecturer, payload(uni))
    assert response.status_code == 201
    assert response.json()["department"]["name"] == "Physics"


def test_a_department_is_required_when_the_lecturer_has_none(uni):
    nobody = make_member(uni, "lecturer", "kofi@example.com")
    response = create(nobody, payload(uni))
    assert response.status_code == 400
    assert "department_id" in response.json()["error"]["details"]


def test_a_department_from_another_institution_is_refused(uni, lecturer):
    other = Institution.objects.create(name="Other University", code="other")
    foreign = Department.objects.create(institution=other, name="Law")
    response = create(lecturer, payload(uni, foreign))
    assert response.status_code == 400
    assert "department_id" in response.json()["error"]["details"]
    assert not Course.objects.exists()


@pytest.mark.parametrize("year", ["2026/2028", "26/27", "abcd", "2026", "2027/2026", "1999/2000"])
def test_academic_years_must_be_two_consecutive_years(uni, physics, lecturer, year):
    response = create(lecturer, payload(uni, physics, academic_year=year))
    assert response.status_code == 400
    assert "academic_year" in response.json()["error"]["details"]


def test_unknown_semesters_are_refused(uni, physics, lecturer):
    response = create(lecturer, payload(uni, physics, semester="fourth"))
    assert response.status_code == 400


def test_the_same_class_cannot_be_created_twice(uni, physics, lecturer):
    first = create(lecturer, payload(uni, physics)).json()
    again = create(lecturer, payload(uni, physics, code="PHY 101", academic_year="2026/2027"))
    assert again.status_code == 409
    error = again.json()["error"]
    assert error["code"] == "duplicate_course"
    assert error["details"] == {"existing_id": first["id"]}


def test_a_colleague_is_told_it_exists_without_being_given_its_id(uni, physics, lecturer):
    create(lecturer, payload(uni, physics))
    colleague = make_member(uni, "lecturer", "kofi@example.com", department=physics)
    response = create(colleague, payload(uni, physics))
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "duplicate_course"
    assert "details" not in error
    assert "section" in error["message"]


def test_a_section_or_semester_makes_a_different_class(uni, physics, lecturer):
    create(lecturer, payload(uni, physics))
    assert create(lecturer, payload(uni, physics, section="b")).json()["section"] == "B"
    assert create(lecturer, payload(uni, physics, semester="second")).status_code == 201
    assert create(lecturer, payload(uni, physics, academic_year="2027/2028")).status_code == 201


def test_students_cannot_create_classes_and_strangers_cannot_target_an_institution(uni, physics):
    student = make_member(uni, "student", "stu@example.com")
    assert create(student, payload(uni, physics)).status_code == 403
    stranger = make_member(
        Institution.objects.create(name="Elsewhere", code="elsewhere"), "lecturer", "x@example.com"
    )
    assert create(stranger, payload(uni, physics)).status_code == 404


def test_an_institution_admin_who_creates_a_class_is_assigned_too(uni, physics):
    admin = make_member(uni, "institution_admin", "admin@example.com", department=physics)
    body = create(admin, payload(uni)).json()
    assert CourseAssignment.objects.filter(course_id=body["id"], user=admin).exists()


def test_anonymous_users_cannot_use_the_course_api(uni):
    assert client_for().get(COURSES).status_code in (401, 403)
    assert client_for().post(COURSES, {}, format="json").status_code in (401, 403)


def test_listing_filters_and_roster_counts(uni, physics, lecturer):
    a = make_course(uni, physics, lecturer, code="PHY101", title="Mechanics")
    b = make_course(uni, physics, lecturer, code="PHY201", title="Optics", semester="second")
    c = make_course(uni, physics, lecturer, code="PHY301", title="Waves", academic_year="2025/2026", is_active=False)
    make_roster_entry(a, "1", "One")
    make_roster_entry(a, "2", "Two")
    removed = make_roster_entry(a, "3", "Three")
    removed.is_active = False
    removed.save()
    client = client_for(lecturer)

    def codes(params):
        return [x["code"] for x in client.get(COURSES, params).json()["results"]]

    assert sorted(codes({})) == ["PHY101", "PHY201"]  # archived hidden by default
    assert codes({"status": "archived"}) == ["PHY301"]
    assert sorted(codes({"status": "all"})) == ["PHY101", "PHY201", "PHY301"]
    assert codes({"q": "optic"}) == ["PHY201"]
    assert codes({"semester": "second"}) == ["PHY201"]
    assert codes({"academic_year": "2025/2026", "status": "all"}) == ["PHY301"]
    counts = {x["code"]: x["roster_count"] for x in client.get(COURSES).json()["results"]}
    assert counts == {"PHY101": 2, "PHY201": 0}  # removed students are not counted


def test_listing_is_paginated(uni, physics, lecturer):
    for n in range(60):
        make_course(uni, physics, lecturer, code=f"C{n:03d}")
    body = client_for(lecturer).get(COURSES).json()
    assert body["count"] == 60 and len(body["results"]) == 50


def test_title_can_change_and_a_class_can_be_archived_and_reopened(uni, physics, lecturer):
    course = make_course(uni, physics, lecturer)
    client = client_for(lecturer)
    url = f"{COURSES}{course.pk}/"

    renamed = client.patch(url, {"title": "  Advanced   Mechanics "}, format="json")
    assert renamed.status_code == 200 and renamed.json()["title"] == "Advanced Mechanics"

    client.patch(url, {"is_active": False}, format="json")
    assert client.get(COURSES).json()["count"] == 0
    assert client.get(url).json()["is_active"] is False  # still reachable by its link

    client.patch(url, {"is_active": True}, format="json")
    assert client.get(COURSES).json()["count"] == 1


def test_identifying_fields_cannot_be_changed_by_patch(uni, physics, lecturer):
    course = make_course(uni, physics, lecturer)
    other = Institution.objects.create(name="Other University", code="other")
    response = client_for(lecturer).patch(
        f"{COURSES}{course.pk}/",
        {"code": "HACK1", "institution_id": str(other.pk), "academic_year": "2030/2031"},
        format="json",
    )
    assert response.status_code == 200
    course.refresh_from_db()
    assert (course.code, course.institution_id, course.academic_year) == ("PHY101", uni.pk, "2026/2027")


def test_blank_or_tiny_titles_are_refused(uni, physics, lecturer):
    course = make_course(uni, physics, lecturer)
    response = client_for(lecturer).patch(f"{COURSES}{course.pk}/", {"title": "ab"}, format="json")
    assert response.status_code == 400


def test_a_courses_department_must_belong_to_its_institution(uni, physics):
    from django.core.exceptions import ValidationError

    other = Institution.objects.create(name="Other University", code="other")
    foreign = Department.objects.create(institution=other, name="Law")
    course = Course(institution=uni, department=foreign, code="X1", title="Xyz", academic_year="2026/2027", semester="first")
    with pytest.raises(ValidationError):
        course.full_clean()


def test_a_personal_workspace_lecturer_can_create_a_class_without_choosing_a_department():
    from tests.helpers import make_member

    workspace = Institution.objects.create(
        name="Ama's workspace", code="personal-ama", kind=Institution.Kind.PERSONAL
    )
    ama = make_member(workspace, "lecturer", "solo@example.com")
    body = {
        "institution_id": str(workspace.pk), "code": "ENG101", "title": "Writing skills",
        "academic_year": "2026/2027", "semester": "first",
    }
    first = create(ama, body)
    assert first.status_code == 201
    assert first.json()["department"]["name"] == "General"
    second = create(ama, {**body, "code": "ENG102"})
    assert second.status_code == 201
    assert Department.objects.filter(institution=workspace).count() == 1  # reused, not duplicated


def test_the_signed_in_payload_says_whether_an_institution_is_a_personal_workspace(uni, physics, lecturer):
    body = client_for(lecturer).get("/api/v1/auth/me/").json()
    assert body["memberships"][0]["institution"]["kind"] == "institution"
