from django.db.models import Case, IntegerField, Q, Value, When
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.core.pagination import StandardPagination
from apps.core.throttles import SearchIpThrottle

from .access import ADMIN_ROLES, get_institution_or_404, require_role
from .models import Department, Institution, Membership
from .serializers import MemberSerializer
from .services import normalise_name

MIN_SEARCH_LENGTH = 3
MAX_INSTITUTION_RESULTS = 10
MAX_DEPARTMENT_RESULTS = 20


def _listable_institutions():
    """Only real, active institutions are discoverable; personal workspaces never are."""
    return Institution.objects.filter(is_active=True, kind=Institution.Kind.INSTITUTION)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([SearchIpThrottle])
def institution_search(request):
    """Public (used during sign-up). Returns names and codes only."""
    query = normalise_name(request.query_params.get("q", ""))
    if len(query) < MIN_SEARCH_LENGTH:
        raise ValidationError({"q": [f"Type at least {MIN_SEARCH_LENGTH} letters to search."]})

    results = (
        _listable_institutions()
        .filter(name__icontains=query)
        .annotate(
            rank=Case(
                When(name__istartswith=query, then=Value(0)),
                default=Value(1),
                output_field=IntegerField(),
            )
        )
        .order_by("rank", "name")[:MAX_INSTITUTION_RESULTS]
    )
    return Response(
        [
            {
                "id": str(i.pk),
                "name": i.name,
                "code": i.code,
                "verified": i.verification == Institution.Verification.VERIFIED,
            }
            for i in results
        ]
    )


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([SearchIpThrottle])
def department_list(request, institution_id):
    """Public (used during sign-up). Active departments of a listable institution."""
    institution = _listable_institutions().filter(pk=institution_id).first()
    if institution is None:
        raise NotFound()

    departments = Department.objects.filter(institution=institution, is_active=True)
    query = normalise_name(request.query_params.get("q", ""))
    if query:
        departments = departments.filter(name__icontains=query)
    return Response(
        [{"id": str(d.pk), "name": d.name} for d in departments.order_by("name")[:MAX_DEPARTMENT_RESULTS]]
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def institution_detail(request, institution_id):
    institution = get_institution_or_404(request.user, institution_id)
    return Response(
        {
            "id": str(institution.pk),
            "name": institution.name,
            "code": institution.code,
            "kind": institution.kind,
            "timezone": institution.timezone,
            "verification": institution.verification,
        }
    )


class InstitutionMemberList(ListAPIView):
    """Institution administrators only. Contains personal data, so it is tightly scoped."""

    serializer_class = MemberSerializer
    pagination_class = StandardPagination
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        institution = get_institution_or_404(self.request.user, self.kwargs["institution_id"])
        require_role(self.request.user, institution, ADMIN_ROLES)

        members = (
            Membership.objects.filter(institution=institution)
            .select_related("user", "department")
            .order_by("user__full_name", "role")
        )
        query = normalise_name(self.request.query_params.get("q", ""))
        if query:
            members = members.filter(
                Q(user__full_name__icontains=query)
                | Q(user__email__icontains=query)
                | Q(member_id__icontains=query)
            )
        return members
