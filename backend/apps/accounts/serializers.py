from rest_framework import serializers


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    # max_length also protects the server from very long password hashing jobs.
    password = serializers.CharField(max_length=128, trim_whitespace=False)
