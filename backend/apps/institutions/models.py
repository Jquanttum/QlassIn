import uuid
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


def validate_timezone(value):
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValidationError(f"'{value}' is not a valid IANA time zone.")


class Institution(models.Model):
    """The tenant boundary. Individual lecturers get a PERSONAL workspace."""

    class Kind(models.TextChoices):
        INSTITUTION = "institution", "Institution"
        PERSONAL = "personal", "Personal workspace"

    class Verification(models.TextChoices):
        SELF_DECLARED = "self_declared", "Self-declared"
        VERIFIED = "verified", "Verified"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    code = models.CharField(
        max_length=40,
        unique=True,
        validators=[
            RegexValidator(
                r"^[a-z0-9][a-z0-9-]*$",
                "Use lowercase letters, digits and hyphens only.",
            )
        ],
    )
    kind = models.CharField(
        max_length=20, choices=Kind.choices, default=Kind.INSTITUTION
    )
    timezone = models.CharField(
        max_length=64, default="UTC", validators=[validate_timezone]
    )
    verification = models.CharField(
        max_length=20, choices=Verification.choices, default=Verification.SELF_DECLARED
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(code=Lower("code")),
                name="institution_code_is_lowercase",
            ),
            models.UniqueConstraint(
                Lower("name"),
                condition=Q(kind="institution"),
                name="institution_name_unique_ci",
            ),
        ]

    def __str__(self):
        return self.name


class Department(models.Model):
    """A department inside one institution (the tenant boundary)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        Institution, on_delete=models.PROTECT, related_name="departments"
    )
    name = models.CharField(max_length=200)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "institution",
                name="uniq_department_institution_name_ci",
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.institution})"


class Membership(models.Model):
    """A user's role, and ID number, inside one institution."""

    class Role(models.TextChoices):
        INSTITUTION_ADMIN = "institution_admin", "Institution administrator"
        DEPARTMENT_ADMIN = "department_admin", "Department administrator"
        LECTURER = "lecturer", "Lecturer"
        STUDENT = "student", "Student"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="memberships",
    )
    institution = models.ForeignKey(
        Institution, on_delete=models.PROTECT, related_name="memberships"
    )
    role = models.CharField(max_length=30, choices=Role.choices)
    member_id = models.CharField(max_length=64, blank=True, default="")
    department = models.ForeignKey(
        Department,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="memberships",
    )
    # Set when someone with authority confirms this person's affiliation.
    verified_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def clean(self):
        super().clean()
        if self.department_id and self.department.institution_id != self.institution_id:
            raise ValidationError("The department belongs to a different institution.")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["institution", "user", "role"],
                name="uniq_membership_institution_user_role",
            ),
            models.UniqueConstraint(
                fields=["institution", "member_id"],
                condition=~Q(member_id=""),
                name="uniq_membership_institution_member_id",
            ),
            models.CheckConstraint(
                condition=~Q(role="student") | ~Q(member_id=""),
                name="student_membership_requires_member_id",
            ),
        ]
        indexes = [models.Index(fields=["user", "is_active"])]

    def __str__(self):
        return f"{self.user} - {self.role} @ {self.institution}"
