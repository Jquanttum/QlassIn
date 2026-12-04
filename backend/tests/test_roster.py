import pytest
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.core.throttles import RosterImportThrottle
from apps.courses.models import RosterEntry
from apps.courses.services import MAX_ROWS
from apps.institutions.models import Department, Institution
from tests.helpers import client_for, make_course, make_member, make_roster_entry

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def setup():
    uni = Institution.objects.create(name="University of Ghana", code="ug")
    physics = Department.objects.create(institution=uni, name="Physics")
    lecturer = make_member(uni, "lecturer", "ama@example.com", department=physics)
    course = make_course(uni, physics, lecturer)
    return {"uni": uni, "lecturer": lecturer, "course": course, "client": client_for(lecturer)}


def roster_url(course):
    return f"/api/v1/courses/{course.pk}/roster/"


def import_url(course):
    return f"/api/v1/courses/{course.pk}/roster/import/"


def upload(client, course, content, name="roster.csv"):
    if isinstance(content, str):
        content = content.encode("utf-8")
    file = SimpleUploadedFile(name, content, content_type="text/csv")
    return client.post(import_url(course), {"file": file}, format="multipart")


def active(course):
    return set(RosterEntry.objects.filter(course=course, is_active=True).values_list("index_number", flat=True))


# ---------- adding and removing one student ----------

def test_adding_a_student_normalises_the_index_number_and_name(setup):
    response = setup["client"].post(
        roster_url(setup["course"]),
        {"index_number": " ps / csc / 21 / 0123 ", "full_name": "  Kofi   Mensah "},
        format="json",
    )
    assert response.status_code == 201
    assert response.json()["index_number"] == "PS/CSC/21/0123"
    assert response.json()["full_name"] == "Kofi Mensah"


def test_the_same_index_number_cannot_be_added_twice(setup):
    make_roster_entry(setup["course"], "10001", "Kofi Mensah")
    response = setup["client"].post(
        roster_url(setup["course"]), {"index_number": "10001", "full_name": "Someone Else"}, format="json"
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "already_on_roster"


@pytest.mark.parametrize(
    "index, name, field",
    [
        ("", "Kofi Mensah", "index_number"),
        ("12 34 =", "Kofi Mensah", "index_number"),
        ("=CMD()", "Kofi Mensah", "index_number"),
        ("10001", "K", "full_name"),
        ("10001", "=HYPERLINK(\"http://evil\")", "full_name"),
        ("10001", "+1555", "full_name"),
        ("10001", "-2+3", "full_name"),
        ("10001", "@SUM(A1)", "full_name"),
        ("10001", "x" * 151, "full_name"),
    ],
)
def test_unsafe_or_missing_values_are_refused(setup, index, name, field):
    response = setup["client"].post(
        roster_url(setup["course"]), {"index_number": index, "full_name": name}, format="json"
    )
    assert response.status_code == 400
    assert field in response.json()["error"]["details"]
    assert not RosterEntry.objects.exists()


def test_removing_a_student_hides_them_and_adding_again_brings_them_back(setup):
    course, client = setup["course"], setup["client"]
    entry = make_roster_entry(course, "10001", "Old Name")
    url = f"{roster_url(course)}{entry.pk}/"

    assert client.delete(url).status_code == 204
    assert client.delete(url).status_code == 204  # safe to repeat
    assert client.get(roster_url(course)).json()["count"] == 0
    assert RosterEntry.objects.filter(pk=entry.pk).exists()  # kept, not erased

    again = client.post(roster_url(course), {"index_number": "10001", "full_name": "New Name"}, format="json")
    assert again.status_code == 201
    assert RosterEntry.objects.count() == 1
    assert client.get(roster_url(course)).json()["results"][0]["full_name"] == "New Name"


def test_the_roster_can_be_searched_sorted_and_is_paginated(setup):
    course, client = setup["course"], setup["client"]
    make_roster_entry(course, "10002", "Yaw Boateng")
    make_roster_entry(course, "10001", "Ama Owusu")
    assert [e["full_name"] for e in client.get(roster_url(course)).json()["results"]] == ["Ama Owusu", "Yaw Boateng"]
    assert [e["index_number"] for e in client.get(roster_url(course), {"q": "boat"}).json()["results"]] == ["10002"]
    assert [e["full_name"] for e in client.get(roster_url(course), {"q": "10001"}).json()["results"]] == ["Ama Owusu"]

    RosterEntry.objects.bulk_create(
        [RosterEntry(course=course, index_number=f"B{n:03d}", full_name=f"Bulk {n:03d}") for n in range(120)]
    )
    body = client.get(roster_url(course)).json()
    assert body["count"] == 122 and len(body["results"]) == 50
    assert len(client.get(roster_url(course), {"limit": 100000}).json()["results"]) == 100


def test_an_archived_class_refuses_roster_changes(setup):
    course, client = setup["course"], setup["client"]
    entry = make_roster_entry(course)
    course.is_active = False
    course.save()
    for response in (
        client.post(roster_url(course), {"index_number": "2", "full_name": "Two Two"}, format="json"),
        client.delete(f"{roster_url(course)}{entry.pk}/"),
        upload(client, course, "index_number,full_name\n3,Three Three\n"),
    ):
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "course_archived"
    assert client.get(roster_url(course)).status_code == 200  # still readable


# ---------- CSV import ----------

def test_import_adds_students_and_reports_the_counts(setup):
    response = upload(setup["client"], setup["course"], "index_number,full_name\n10001,Ama Owusu\n10002,Yaw Boateng\n")
    assert response.status_code == 200
    assert response.json() == {"added": 2, "reactivated": 0, "skipped_existing": 0, "error_count": 0, "errors": []}
    assert active(setup["course"]) == {"10001", "10002"}


def test_importing_the_same_file_twice_adds_nothing_new(setup):
    content = "index_number,full_name\n10001,Ama Owusu\n10002,Yaw Boateng\n"
    upload(setup["client"], setup["course"], content)
    second = upload(setup["client"], setup["course"], content).json()
    assert (second["added"], second["skipped_existing"]) == (0, 2)
    assert RosterEntry.objects.count() == 2


def test_import_reactivates_removed_students(setup):
    entry = make_roster_entry(setup["course"], "10001", "Old Name")
    entry.is_active = False
    entry.save()
    result = upload(setup["client"], setup["course"], "index_number,full_name\n10001,New Name\n").json()
    assert (result["added"], result["reactivated"]) == (0, 1)
    entry.refresh_from_db()
    assert entry.is_active and entry.full_name == "New Name"


@pytest.mark.parametrize(
    "content",
    [
        "Index No.,Name\n10001,Ama Owusu\n",
        "INDEX NUMBER,Full Name\n10001,Ama Owusu\n",
        "student_id;student_name\n10001;Ama Owusu\n",
        "index_number\tfull_name\n10001\tAma Owusu\n",
        "\ufeffindex_number,full_name\r\n10001,Ama Owusu\r\n",
        "Notes,index_number,full_name,Extra\nx,10001,Ama Owusu,y\n",
        "\n\nindex_number,full_name\n\n10001,Ama Owusu\n\n",
    ],
)
def test_import_understands_common_spreadsheet_exports(setup, content):
    result = upload(setup["client"], setup["course"], content)
    assert result.status_code == 200
    assert result.json()["added"] == 1
    assert active(setup["course"]) == {"10001"}


def test_import_reads_windows_encoded_names(setup):
    content = "index_number,full_name\n10001,Jos\u00e9 Mensah\n".encode("cp1252")
    upload(setup["client"], setup["course"], content)
    assert RosterEntry.objects.get().full_name == "Jos\u00e9 Mensah"


def test_bad_rows_are_reported_with_row_numbers_while_good_rows_are_saved(setup):
    content = (
        "index_number,full_name\n"
        "10001,Ama Owusu\n"          # row 2: fine
        ",No Index\n"                # row 3: missing index
        "10003,=HYPERLINK(\"x\")\n"  # row 4: formula-like name
        "10001,Ama Again\n"          # row 5: repeated in file
        "bad index!,Some One\n"      # row 6: bad characters
        "10006,Yaw Boateng\n"        # row 7: fine
    )
    result = upload(setup["client"], setup["course"], content).json()
    assert (result["added"], result["error_count"]) == (2, 4)
    assert [e["row"] for e in result["errors"]] == [3, 4, 5, 6]
    assert "row 2" in result["errors"][2]["message"]
    assert active(setup["course"]) == {"10001", "10006"}


@pytest.mark.parametrize(
    "content",
    [
        "",
        "   \n\n",
        "full_name\nAma Owusu\n",
        "index_number\n10001\n",
        "name,age\nAma,30\n",
        b"\x89PNG\r\n\x1a\n\x00\x00binary",
    ],
)
def test_files_that_are_not_rosters_are_refused(setup, content):
    response = upload(setup["client"], setup["course"], content)
    assert response.status_code == 400
    assert "file" in response.json()["error"]["details"]
    assert not RosterEntry.objects.exists()


def test_import_needs_a_file(setup):
    response = setup["client"].post(import_url(setup["course"]), {}, format="multipart")
    assert response.status_code == 400
    assert "file" in response.json()["error"]["details"]


def test_oversized_and_overlong_files_are_refused(setup):
    huge = upload(setup["client"], setup["course"], "index_number,full_name\n" + "1,Aa\n" * 300_000)
    assert huge.status_code == 400
    rows = "index_number,full_name\n" + "".join(f"{n},Student {n}\n" for n in range(MAX_ROWS + 1))
    long = upload(setup["client"], setup["course"], rows)
    assert long.status_code == 400
    assert "rows" in long.json()["error"]["details"]["file"][0]
    assert not RosterEntry.objects.exists()


def test_import_is_throttled_per_user(setup, monkeypatch):
    monkeypatch.setitem(RosterImportThrottle.THROTTLE_RATES, "roster_import", "2/hour")
    content = "index_number,full_name\n10001,Ama Owusu\n"
    assert upload(setup["client"], setup["course"], content).status_code == 200
    assert upload(setup["client"], setup["course"], content).status_code == 200
    blocked = upload(setup["client"], setup["course"], content)
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited"
