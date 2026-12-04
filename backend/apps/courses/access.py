"""Which courses a user may see and manage.

A course is reachable if the user is assigned to it AND still holds an active
staff membership in its institution, or if the user administers its institution.
Anything else behaves exactly like a course that does not exist.
"""

from django.db.models import Q
from rest_framework.exceptions import NotFound

from apps.institutions.access import ADMIN_ROLES, STAFF_ROLES, institutions_for

from .models import Course, CourseAssignment


def courses_for(user):
    if not getattr(user, "is_authenticated", False):
        return Course.objects.none()
    assigned = CourseAssignment.objects.filter(user=user).values("course_id")
    return Course.objects.filter(
        Q(pk__in=assigned, institution__in=institutions_for(user, STAFF_ROLES))
        | Q(institution__in=institutions_for(user, ADMIN_ROLES))
    )


def get_course_or_404(user, course_id):
    course = (
        courses_for(user).select_related("institution", "department").filter(pk=course_id).first()
    )
    if course is None:
        raise NotFound()
    return course
