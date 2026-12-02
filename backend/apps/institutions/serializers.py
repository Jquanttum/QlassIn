from rest_framework import serializers


class MemberSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    full_name = serializers.CharField(source="user.full_name")
    email = serializers.CharField(source="user.email")
    role = serializers.CharField()
    member_id = serializers.CharField()
    department = serializers.SerializerMethodField()
    verified = serializers.SerializerMethodField()
    is_active = serializers.BooleanField()

    def get_department(self, obj):
        return obj.department.name if obj.department_id else None

    def get_verified(self, obj):
        return obj.verified_at is not None
