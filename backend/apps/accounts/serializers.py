from rest_framework import serializers

from apps.institutions.models import validate_timezone


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    # max_length also protects the server from very long password hashing jobs.
    password = serializers.CharField(max_length=128, trim_whitespace=False)


class NewInstitutionSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=3, max_length=200)
    timezone = serializers.CharField(max_length=64, default="UTC", validators=[validate_timezone])


class NewDepartmentSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=200)


class LecturerSignupSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=2, max_length=150)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    mode = serializers.ChoiceField(choices=["institution", "personal"])
    institution_id = serializers.UUIDField(required=False)
    new_institution = NewInstitutionSerializer(required=False)
    department_id = serializers.UUIDField(required=False)
    new_department = NewDepartmentSerializer(required=False)

    def validate(self, attrs):
        has_institution = "institution_id" in attrs
        has_new_institution = "new_institution" in attrs
        has_department = "department_id" in attrs
        has_new_department = "new_department" in attrs

        if attrs["mode"] == "personal":
            if has_institution or has_new_institution or has_department or has_new_department:
                raise serializers.ValidationError(
                    {"mode": ["A personal workspace does not use an institution or department."]}
                )
            return attrs

        if has_institution == has_new_institution:
            raise serializers.ValidationError(
                {"institution_id": ["Select an institution, or add a new one (not both)."]}
            )
        if has_department == has_new_department:
            raise serializers.ValidationError(
                {"department_id": ["Select a department, or add a new one (not both)."]}
            )
        if has_new_institution and has_department:
            raise serializers.ValidationError(
                {"department_id": ["A new institution cannot use an existing department."]}
            )
        return attrs
