import logging

from django.contrib.auth import login, logout
from django.middleware.csrf import get_token
from rest_framework import status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from .authentication import CsrfEnforcedAuthentication
from apps.core.throttles import SignupIpThrottle
from apps.institutions.services import register_lecturer

from .serializers import LecturerSignupSerializer, LoginSerializer
from .services import authenticate_staff, build_me_payload
from .throttles import LoginAccountThrottle, LoginIpThrottle

security_log = logging.getLogger("qlassin.security")


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def csrf(request):
    """Set the CSRF cookie so the browser app can send it back as a header."""
    get_token(request)
    return Response({"detail": "CSRF cookie set."})


@api_view(["POST"])
@authentication_classes([CsrfEnforcedAuthentication])
@permission_classes([AllowAny])
@throttle_classes([LoginIpThrottle, LoginAccountThrottle])
def login_view(request):
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    user = authenticate_staff(
        serializer.validated_data["email"], serializer.validated_data["password"]
    )
    if user is None:
        security_log.warning("Staff login failed")
        return Response(
            {
                "error": {
                    "code": "invalid_credentials",
                    "message": "The email or password is not correct.",
                }
            },
            status=status.HTTP_401_UNAUTHORIZED,
        )

    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    security_log.info("Staff login succeeded user_id=%s", user.pk)
    return Response(build_me_payload(user))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout_view(request):
    security_log.info("Logout user_id=%s", request.user.pk)
    logout(request)
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    return Response(build_me_payload(request.user))


@api_view(["POST"])
@authentication_classes([CsrfEnforcedAuthentication])
@permission_classes([AllowAny])
@throttle_classes([SignupIpThrottle])
def lecturer_signup(request):
    serializer = LecturerSignupSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    user = register_lecturer(**serializer.validated_data)

    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    security_log.info(
        "Lecturer signup succeeded user_id=%s mode=%s", user.pk, serializer.validated_data["mode"]
    )
    return Response(build_me_payload(user), status=status.HTTP_201_CREATED)
