import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower


class Course(models.Model):
    """One offering of a class: a code taught in one institution, year, semester and section."""

    class Semester(models.TextChoices):
        FIRST = "first", "First semester"
        SECOND = "second", "Second semester"
        THIRD = "third", "Third semester"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    institution = models.ForeignKey(
        "institutions.Institution", on_delete=models.PROTECT, related_name="courses"
    )
    department = models.ForeignKey(
        "institutions.Department", on_delete=models.PROTECT, related_name="courses"
    )
    code = models.CharField(max_length=30)
    title = models.CharField(max_length=200)
    academic_year = models.CharField(max_length=9)
    semester = models.CharField(max_length=10, choices=Semester.choices)
    section = models.CharField(max_length=30, blank=True, default="")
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
                Lower("code"),
                Lower("section"),
                "institution",
                "academic_year",
                "semester",
                name="uniq_course_offering",
            ),
        ]
        indexes = [models.Index(fields=["institution", "is_active"])]

    def clean(self):
        super().clean()
        if self.department_id and self.department.institution_id != self.institution_id:
            raise ValidationError("The department belongs to a different institution.")

    def __str__(self):
        return f"{self.code} {self.academic_year} {self.semester}"


class CourseAssignment(models.Model):
    """Who teaches a course. Access also needs an active staff membership in the institution."""

    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="assignments")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="course_assignments"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["course", "user"], name="uniq_course_assignment"),
        ]


class RosterEntry(models.Model):
    """A student the lecturer expects in this class. Removing one only deactivates it."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name="roster_entries")
    index_number = models.CharField(max_length=64)
    full_name = models.CharField(max_length=150)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["course", "index_number"], name="uniq_roster_course_index"),
        ]
        indexes = [models.Index(fields=["course", "is_active"])]

    def __str__(self):
        return f"{self.index_number} {self.full_name}"
