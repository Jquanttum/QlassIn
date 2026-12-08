from django.contrib.auth import get_user_model

STAFF_ROLES = ("institution_admin", "department_admin", "lecturer")


def has_staff_access(user):
    """True if the user holds an active staff role in an active institution."""
    from apps.institutions.models import Membership

    return Membership.objects.filter(
        user=user,
        is_active=True,
        institution__is_active=True,
        role__in=STAFF_ROLES,
    ).exists()


def authenticate_staff(email, password):
    """Return the user for a valid staff email and password, otherwise None.

    Every failure looks the same to the caller, and the work done is similar
    whether or not the account exists.
    """
    user_model = get_user_model()
    normalised = (email or "").strip().lower()
    user = user_model.objects.filter(email__iexact=normalised).first() if normalised else None

    if user is None:
        user_model().set_password(password)  # spend comparable time on unknown emails
        return None

    password_ok = user.check_password(password)
    if password_ok and user.is_active and has_staff_access(user):
        return user
    return None


def build_me_payload(user):
    from apps.institutions.models import Membership

    memberships = (
        Membership.objects.filter(user=user, is_active=True, institution__is_active=True)
        .select_related("institution", "department")
        .order_by("institution__name", "role")
    )
    return {
        "user": {"id": str(user.pk), "full_name": user.full_name, "email": user.email},
        "memberships": [
            {
                "id": str(m.pk),
                "role": m.role,
                "member_id": m.member_id,
                "verified": m.verified_at is not None,
                "department": (
                    {"id": str(m.department_id), "name": m.department.name}
                    if m.department_id
                    else None
                ),
                "institution": {
                    "id": str(m.institution_id),
                    "name": m.institution.name,
                    "code": m.institution.code,
                    "kind": m.institution.kind,
                    "verification": m.institution.verification,
                },
            }
            for m in memberships
        ],
    }
