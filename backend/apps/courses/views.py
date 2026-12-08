from django.db.models import Count, Q
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    parser_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.pagination import StandardPagination
from apps.core.throttles import RosterImportThrottle
from apps.institutions.access import (
    STAFF_ROLES,
    active_memberships,
    get_institution_or_404,
    require_role,
)
from apps.institutions.models import Department, Institution

from .access import courses_for, get_course_or_404
from .models import RosterEntry
from .serializers import (
    CourseCreateSerializer,
    CourseSerializer,
    CourseUpdateSerializer,
    RosterEntryInputSerializer,
    RosterEntrySerializer,
)
from .services import add_roster_entry, create_course, import_roster, remove_roster_entry, require_open_course


def _with_roster_count(queryset):
    return queryset.select_related("institution", "department").annotate(
        roster_count=Count("roster_entries", filter=Q(roster_entries__is_active=True))
    )


def _paginate(request, queryset, serializer_class):
    paginator = StandardPagination()
    page = paginator.paginate_queryset(queryset, request)
    return paginator.get_paginated_response(serializer_class(page, many=True).data)


PERSONAL_DEPARTMENT = "General"


def _choose_department(user, institution, department_id):
    if institution.kind == Institution.Kind.PERSONAL:
        # A private workspace has no departments to pick from, so every class goes in one default.
        department, _ = Department.objects.get_or_create(
            institution=institution, name=PERSONAL_DEPARTMENT, defaults={"created_by": user}
        )
        return department
    if department_id is None:
        own = active_memberships(user, STAFF_ROLES).filter(
            institution=institution, department__isnull=False
        ).first()
        department_id = own.department_id if own else None
    if department_id is None:
        raise ValidationError({"department_id": ["Choose a department for this class."]})
    department = Department.objects.filter(
        pk=department_id, institution=institution, is_active=True
    ).first()
    if department is None:
        raise ValidationError({"department_id": ["That department is not part of this institution."]})
    return department


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def course_collection(request):
    if request.method == "POST":
        serializer = CourseCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        institution = get_institution_or_404(request.user, data["institution_id"])
        require_role(request.user, institution, STAFF_ROLES)
        department = _choose_department(request.user, institution, data.get("department_id"))
        course = create_course(
            user=request.user,
            institution=institution,
            department=department,
            code=data["code"],
            title=data["title"],
            academic_year=data["academic_year"],
            semester=data["semester"],
            section=data["section"],
        )
        created = _with_roster_count(courses_for(request.user)).get(pk=course.pk)
        return Response(CourseSerializer(created).data, status=status.HTTP_201_CREATED)

    courses = _with_roster_count(courses_for(request.user))
    params = request.query_params
    state = params.get("status", "active")
    if state == "active":
        courses = courses.filter(is_active=True)
    elif state == "archived":
        courses = courses.filter(is_active=False)
    query = " ".join(params.get("q", "").split())
    if query:
        courses = courses.filter(Q(code__icontains=query) | Q(title__icontains=query))
    if params.get("academic_year"):
        courses = courses.filter(academic_year=params["academic_year"])
    if params.get("semester"):
        courses = courses.filter(semester=params["semester"])
    if params.get("institution"):
        courses = courses.filter(institution_id=params["institution"]) if _is_uuid(params["institution"]) else courses.none()
    return _paginate(request, courses.order_by("-academic_year", "semester", "code", "section"), CourseSerializer)


def _is_uuid(value):
    import uuid

    try:
        uuid.UUID(str(value))
    except ValueError:
        return False
    return True


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def course_detail(request, course_id):
    course = get_course_or_404(request.user, course_id)
    if request.method == "PATCH":
        serializer = CourseUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        for field, value in serializer.validated_data.items():
            setattr(course, field, " ".join(value.split()) if field == "title" else value)
        course.save(update_fields=list(serializer.validated_data) or None)
    return Response(CourseSerializer(_with_roster_count(courses_for(request.user)).get(pk=course.pk)).data)


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
def roster_collection(request, course_id):
    course = get_course_or_404(request.user, course_id)
    if request.method == "POST":
        serializer = RosterEntryInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = add_roster_entry(course=course, user=request.user, **serializer.validated_data)
        return Response(RosterEntrySerializer(entry).data, status=status.HTTP_201_CREATED)

    entries = RosterEntry.objects.filter(course=course, is_active=True)
    query = " ".join(request.query_params.get("q", "").split())
    if query:
        entries = entries.filter(Q(index_number__icontains=query) | Q(full_name__icontains=query))
    return _paginate(request, entries.order_by("full_name", "index_number"), RosterEntrySerializer)


@api_view(["DELETE"])
@permission_classes([IsAuthenticated])
def roster_entry_detail(request, course_id, entry_id):
    course = get_course_or_404(request.user, course_id)
    entry = RosterEntry.objects.filter(course=course, pk=entry_id).first()
    if entry is None:
        raise NotFound()
    remove_roster_entry(course=course, entry=entry, user=request.user)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@parser_classes([MultiPartParser])
@throttle_classes([RosterImportThrottle])
def roster_import(request, course_id):
    course = get_course_or_404(request.user, course_id)
    require_open_course(course)
    upload = request.FILES.get("file")
    if upload is None:
        raise ValidationError({"file": ["Choose a CSV file to upload."]})
    return Response(import_roster(course=course, user=request.user, raw=upload.read()))
