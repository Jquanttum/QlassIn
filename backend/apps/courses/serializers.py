from rest_framework import serializers

from .models import Course
from .services import normalise_academic_year


class CourseSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    code = serializers.CharField()
    title = serializers.CharField()
    academic_year = serializers.CharField()
    semester = serializers.CharField()
    section = serializers.CharField()
    is_active = serializers.BooleanField()
    institution = serializers.SerializerMethodField()
    department = serializers.SerializerMethodField()
    roster_count = serializers.IntegerField(default=0)

    def get_institution(self, obj):
        return {"id": str(obj.institution_id), "name": obj.institution.name}

    def get_department(self, obj):
        return {"id": str(obj.department_id), "name": obj.department.name}


class CourseCreateSerializer(serializers.Serializer):
    institution_id = serializers.UUIDField()
    department_id = serializers.UUIDField(required=False)
    code = serializers.CharField(min_length=2, max_length=30)
    title = serializers.CharField(min_length=3, max_length=200)
    academic_year = serializers.CharField(max_length=20)
    semester = serializers.ChoiceField(choices=Course.Semester.choices)
    section = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")

    def validate_academic_year(self, value):
        try:
            return normalise_academic_year(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))


class CourseUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(min_length=3, max_length=200, required=False)
    is_active = serializers.BooleanField(required=False)


class RosterEntryInputSerializer(serializers.Serializer):
    index_number = serializers.CharField(max_length=100)
    full_name = serializers.CharField(max_length=200)


class RosterEntrySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    index_number = serializers.CharField()
    full_name = serializers.CharField()
