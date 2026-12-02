import pytest
from django.core.cache import cache

from apps.core.throttles import SearchIpThrottle
from apps.institutions.models import Department, Institution
from tests.helpers import client_for

pytestmark = pytest.mark.django_db

SEARCH = "/api/v1/institutions/search/"


@pytest.fixture(autouse=True)
def clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def institutions():
    return {
        "ug": Institution.objects.create(name="University of Ghana", code="university-of-ghana"),
        "knust": Institution.objects.create(name="Kwame Nkrumah University of Science and Technology", code="knust"),
        "ucc": Institution.objects.create(name="University of Cape Coast", code="ucc"),
    }


def names(response):
    return [item["name"] for item in response.json()]


def test_search_is_public_and_case_insensitive(institutions):
    response = client_for().get(SEARCH, {"q": "GHANA"})
    assert response.status_code == 200
    assert names(response) == ["University of Ghana"]


def test_search_returns_only_safe_fields(institutions):
    item = client_for().get(SEARCH, {"q": "ghana"}).json()[0]
    assert set(item) == {"id", "name", "code", "verified"}
    assert item["verified"] is False


def test_names_that_start_with_the_query_come_first(institutions):
    response = client_for().get(SEARCH, {"q": "university"})
    assert names(response)[0] in ("University of Cape Coast", "University of Ghana")
    assert "Kwame Nkrumah University of Science and Technology" == names(response)[-1]


def test_search_needs_at_least_three_letters(institutions):
    response = client_for().get(SEARCH, {"q": "un"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"
    assert client_for().get(SEARCH).status_code == 400


def test_whitespace_is_ignored_when_measuring_and_matching(institutions):
    assert client_for().get(SEARCH, {"q": "  ghana  "}).status_code == 200
    assert client_for().get(SEARCH, {"q": "  g   "}).status_code == 400


def test_search_hides_inactive_institutions_and_personal_workspaces(institutions):
    Institution.objects.filter(pk=institutions["ucc"].pk).update(is_active=False)
    Institution.objects.create(
        name="Ama's workspace", code="personal-ama", kind=Institution.Kind.PERSONAL
    )
    assert names(client_for().get(SEARCH, {"q": "cape"})) == []
    assert names(client_for().get(SEARCH, {"q": "workspace"})) == []


def test_search_results_are_capped_at_ten():
    for n in range(15):
        Institution.objects.create(name=f"Northern College {n:02d}", code=f"nc-{n:02d}")
    assert len(client_for().get(SEARCH, {"q": "northern"}).json()) == 10


def test_percent_and_underscore_are_matched_literally(institutions):
    assert names(client_for().get(SEARCH, {"q": "%%%"})) == []
    assert names(client_for().get(SEARCH, {"q": "___"})) == []


def test_search_is_throttled(institutions, monkeypatch):
    monkeypatch.setitem(SearchIpThrottle.THROTTLE_RATES, "search_ip", "2/min")
    client = client_for()
    assert client.get(SEARCH, {"q": "ghana"}).status_code == 200
    assert client.get(SEARCH, {"q": "ghana"}).status_code == 200
    blocked = client.get(SEARCH, {"q": "ghana"})
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "rate_limited"


def departments_url(institution):
    return f"/api/v1/institutions/{institution.pk}/departments/"


def test_department_list_is_public_sorted_and_filterable(institutions):
    ug = institutions["ug"]
    for name in ("Physics", "Computer Science", "Chemistry"):
        Department.objects.create(institution=ug, name=name)
    response = client_for().get(departments_url(ug))
    assert [d["name"] for d in response.json()] == ["Chemistry", "Computer Science", "Physics"]
    filtered = client_for().get(departments_url(ug), {"q": "comp"})
    assert [d["name"] for d in filtered.json()] == ["Computer Science"]
    assert set(response.json()[0]) == {"id", "name"}


def test_department_list_only_shows_that_institutions_active_departments(institutions):
    Department.objects.create(institution=institutions["ug"], name="Physics")
    Department.objects.create(institution=institutions["ucc"], name="Fisheries")
    Department.objects.create(institution=institutions["ug"], name="Closed", is_active=False)
    response = client_for().get(departments_url(institutions["ug"]))
    assert [d["name"] for d in response.json()] == ["Physics"]


def test_department_list_is_404_for_unknown_inactive_or_personal(institutions):
    import uuid

    personal = Institution.objects.create(
        name="Ama's workspace", code="personal-ama", kind=Institution.Kind.PERSONAL
    )
    Institution.objects.filter(pk=institutions["ucc"].pk).update(is_active=False)
    unknown = client_for().get(f"/api/v1/institutions/{uuid.uuid4()}/departments/")
    assert unknown.status_code == 404
    assert client_for().get(departments_url(personal)).status_code == 404
    inactive = client_for().get(departments_url(institutions["ucc"]))
    assert inactive.status_code == 404
    assert inactive.json() == unknown.json()
