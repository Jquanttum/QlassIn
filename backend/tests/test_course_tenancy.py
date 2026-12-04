"""Adversarial tests: who can reach a class, its roster and its students' personal data?"""

import uuid

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.courses.access import courses_for
from apps.courses.models import CourseAssignment, RosterEntry
from apps.institutions.models import Department, Institution, Membership
from tests.helpers import client_for, make_course, make_member, make_roster_entry

pytestmark = pytest.mark.django_db

COURSES = "/api/v1/courses/"


@pytest.fixture
def world():
    """Institution A: an admin, two lecturers (one class each) and a student. Institution B: the same shape."""
    a = Institution.objects.create(name="University A", code="uni-a")
    b = Institution.objects.create(name="University B", code="uni-b")
    dept_a = Department.objects.create(institution=a, name="Physics A")
    dept_b = Department.objects.create(institution=b, name="Physics B")
    w = {"a": a, "b": b, "dept_a": dept_a, "dept_b": dept_b}
    w["admin_a"] = make_member(a, "institution_admin", "admin_a@example.com", department=dept_a)
    w["lect_a1"] = make_member(a, "lecturer", "lect_a1@example.com", department=dept_a)
    w["lect_a2"] = make_member(a, "lecturer", "lect_a2@example.com", department=dept_a)
    w["stu_a"] = make_member(a, "student", "stu_a@example.com")
    w["admin_b"] = make_member(b, "institution_admin", "admin_b@example.com", department=dept_b)
    w["lect_b"] = make_member(b, "lecturer", "lect_b@example.com", department=dept_b)
    w["course1"] = make_course(a, dept_a, w["lect_a1"], code="PHY101")
    w["course2"] = make_course(a, dept_a, w["lect_a2"], code="PHY102")
    w["course_b"] = make_course(b, dept_b, w["lect_b"], code="PHY201")
    w["entry1"] = make_roster_entry(w["course1"], "A1-001", "Alpha One")
    w["entry2"] = make_roster_entry(w["course2"], "A2-001", "Alpha Two")
    w["entry_b"] = make_roster_entry(w["course_b"], "B-001", "Bravo One")
    return w


def detail(course):
    return f"{COURSES}{course.pk}/"


def roster(course):
    return f"{COURSES}{course.pk}/roster/"


def csv_file():
    return {"file": SimpleUploadedFile("r.csv", b"index_number,full_name\nZ-1,Zed One\n", content_type="text/csv")}


def request_all(client, course, entry):
    """Every course-scoped endpoint, returned by name."""
    return {
        "detail": client.get(detail(course)),
        "patch": client.patch(detail(course), {"title": "Hacked title"}, format="json"),
        "roster_list": client.get(roster(course)),
        "roster_add": client.post(roster(course), {"index_number": "Z-9", "full_name": "Intruder"}, format="json"),
        "roster_delete": client.delete(f"{roster(course)}{entry.pk}/"),
        "roster_import": client.post(f"{roster(course)}import/", csv_file(), format="multipart"),
    }


def test_the_assigned_lecturer_can_use_every_endpoint(world):
    results = request_all(client_for(world["lect_a1"]), world["course1"], world["entry1"])
    assert {name: r.status_code for name, r in results.items()} == {
        "detail": 200, "patch": 200, "roster_list": 200, "roster_add": 201, "roster_delete": 204, "roster_import": 200,
    }


def test_an_institution_admin_can_manage_every_class_in_their_institution(world):
    client = client_for(world["admin_a"])
    for course in (world["course1"], world["course2"]):
        assert client.get(detail(course)).status_code == 200
        assert client.get(roster(course)).status_code == 200


@pytest.mark.parametrize("user_key", ["lect_a2", "stu_a", "lect_b", "admin_b"])
def test_everyone_else_gets_a_404_on_every_endpoint(world, user_key):
    results = request_all(client_for(world[user_key]), world["course1"], world["entry1"])
    assert {r.status_code for r in results.values()} == {404}
    world["course1"].refresh_from_db()
    assert world["course1"].title == "Mechanics"  # the PATCH did nothing
    assert RosterEntry.objects.filter(pk=world["entry1"].pk, is_active=True).exists()
    assert not RosterEntry.objects.filter(index_number__in=["Z-9", "Z-1"]).exists()


def test_other_peoples_classes_look_exactly_like_missing_ones(world):
    client = client_for(world["lect_a1"])
    colleague = client.get(detail(world["course2"]))
    other_institution = client.get(detail(world["course_b"]))
    missing = client.get(detail(type("Fake", (), {"pk": uuid.uuid4()})))
    assert colleague.status_code == other_institution.status_code == missing.status_code == 404
    assert colleague.json() == other_institution.json() == missing.json()


def test_anonymous_users_are_turned_away(world):
    results = request_all(client_for(), world["course1"], world["entry1"])
    for response in results.values():
        assert response.status_code in (401, 403)
        assert response.json()["error"]["code"] == "not_authenticated"


def test_lists_only_contain_classes_the_user_may_manage(world):
    def codes(user):
        return sorted(c["code"] for c in client_for(user).get(COURSES).json()["results"])

    assert codes(world["lect_a1"]) == ["PHY101"]
    assert codes(world["lect_a2"]) == ["PHY102"]
    assert codes(world["admin_a"]) == ["PHY101", "PHY102"]
    assert codes(world["lect_b"]) == ["PHY201"]
    assert codes(world["admin_b"]) == ["PHY201"]
    assert codes(world["stu_a"]) == []


def test_filters_cannot_reach_other_institutions(world):
    client = client_for(world["lect_a1"])
    assert client.get(COURSES, {"institution": str(world["b"].pk)}).json()["results"] == []
    assert client.get(COURSES, {"institution": "not-a-uuid"}).json()["results"] == []
    assert client.get(COURSES, {"q": "PHY201"}).json()["results"] == []
    assert client.get(COURSES, {"status": "all", "q": "PHY102"}).json()["results"] == []


def test_the_roster_only_ever_shows_that_classs_students(world):
    body = client_for(world["lect_a1"]).get(roster(world["course1"])).content.decode()
    assert "Alpha One" in body
    for leaked in ("Alpha Two", "Bravo One", "A2-001", "B-001"):
        assert leaked not in body
    searched = client_for(world["lect_a1"]).get(roster(world["course1"]), {"q": "Bravo"}).json()
    assert searched["results"] == []


def test_a_roster_entry_cannot_be_reached_through_a_different_class(world):
    client = client_for(world["lect_a1"])
    # Another class of the same institution, and a class of another institution.
    for foreign_entry in (world["entry2"], world["entry_b"]):
        response = client.delete(f"{roster(world['course1'])}{foreign_entry.pk}/")
        assert response.status_code == 404
        foreign_entry.refresh_from_db()
        assert foreign_entry.is_active
    # Even a lecturer who teaches both classes cannot cross them through the URL.
    CourseAssignment.objects.create(course=world["course2"], user=world["lect_a1"])
    response = client.delete(f"{roster(world['course1'])}{world['entry2'].pk}/")
    assert response.status_code == 404


def test_creating_a_class_in_another_institution_is_blocked(world):
    client = client_for(world["lect_a1"])
    body = {"code": "NEW1", "title": "New class", "academic_year": "2026/2027", "semester": "first"}
    into_b = client.post(COURSES, {**body, "institution_id": str(world["b"].pk)}, format="json")
    assert into_b.status_code == 404
    with_foreign_department = client.post(
        COURSES,
        {**body, "institution_id": str(world["a"].pk), "department_id": str(world["dept_b"].pk)},
        format="json",
    )
    assert with_foreign_department.status_code == 400
    assert not world["a"].courses.filter(code="NEW1").exists()
    assert not world["b"].courses.filter(code="NEW1").exists()


def test_a_student_cannot_create_a_class_even_in_their_own_institution(world):
    body = {
        "institution_id": str(world["a"].pk), "department_id": str(world["dept_a"].pk),
        "code": "NEW1", "title": "New class", "academic_year": "2026/2027", "semester": "first",
    }
    assert client_for(world["stu_a"]).post(COURSES, body, format="json").status_code == 403


def test_ending_a_membership_cuts_off_access_even_though_the_assignment_remains(world):
    Membership.objects.filter(user=world["lect_a1"]).update(is_active=False)
    assert CourseAssignment.objects.filter(user=world["lect_a1"]).exists()
    client = client_for(world["lect_a1"])
    assert client.get(detail(world["course1"])).status_code == 404
    assert client.get(COURSES).json()["results"] == []


def test_changing_a_role_to_student_cuts_off_access(world):
    Membership.objects.filter(user=world["lect_a1"]).update(role="student", member_id="S-1")
    assert client_for(world["lect_a1"]).get(detail(world["course1"])).status_code == 404


def test_a_deactivated_institution_cuts_off_everyone(world):
    Institution.objects.filter(pk=world["a"].pk).update(is_active=False)
    for key in ("lect_a1", "admin_a"):
        assert client_for(world[key]).get(detail(world["course1"])).status_code == 404


def test_admin_rights_are_per_institution(world):
    # Admin of A who is only a lecturer, not assigned, in B.
    Membership.objects.create(user=world["admin_a"], institution=world["b"], role="lecturer")
    client = client_for(world["admin_a"])
    assert client.get(detail(world["course_b"])).status_code == 404
    assert client.get(detail(world["course1"])).status_code == 200


def test_courses_for_helper_matches_the_documented_rules(world):
    assert set(courses_for(world["lect_a1"])) == {world["course1"]}
    assert set(courses_for(world["admin_a"])) == {world["course1"], world["course2"]}
    assert set(courses_for(world["stu_a"])) == set()
    from django.contrib.auth.models import AnonymousUser

    assert not courses_for(AnonymousUser()).exists()


def test_a_platform_superuser_has_no_class_access_through_the_api(world):
    from django.contrib.auth import get_user_model

    root = get_user_model().objects.create_superuser("root", password="x", email="root@example.com", full_name="Root")
    assert client_for(root).get(detail(world["course1"])).status_code == 404
    assert client_for(root).get(COURSES).json()["results"] == []
