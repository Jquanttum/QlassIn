"""The single place that decides which institutions a user may touch.

Every tenant-scoped endpoint must go through these helpers. They never trust an
institution id from the request: access always comes from the user's own active
memberships.
"""

from rest_framework.exceptions import NotFound, PermissionDenied

from .models import Institution, Membership

ADMIN_ROLES = (Membership.Role.INSTITUTION_ADMIN,)
STAFF_ROLES = (
    Membership.Role.LECTURER,
    Membership.Role.INSTITUTION_ADMIN,
    Membership.Role.DEPARTMENT_ADMIN,
)


def active_memberships(user, roles=None):
    if not getattr(user, "is_authenticated", False):
        return Membership.objects.none()
    memberships = Membership.objects.filter(
        user=user, is_active=True, institution__is_active=True
    )
    if roles:
        memberships = memberships.filter(role__in=roles)
    return memberships


def institutions_for(user, roles=None):
    return Institution.objects.filter(
        pk__in=active_memberships(user, roles).values("institution_id")
    )


def scope_to_user(queryset, user, *, field="institution", roles=None):
    """Restrict any queryset that has an institution relation to the user's institutions."""
    ids = active_memberships(user, roles).values("institution_id")
    return queryset.filter(**{f"{field}__in": ids})


def get_institution_or_404(user, institution_id):
    """Non-members get 404, so an id cannot be probed to see whether it exists."""
    institution = institutions_for(user).filter(pk=institution_id).first()
    if institution is None:
        raise NotFound()
    return institution


def require_role(user, institution, roles):
    """Members who lack the needed role get 403: they already know it exists."""
    if not active_memberships(user, roles).filter(institution=institution).exists():
        raise PermissionDenied()
