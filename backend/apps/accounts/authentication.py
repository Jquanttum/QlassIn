from rest_framework.authentication import SessionAuthentication


class CsrfEnforcedAuthentication(SessionAuthentication):
    """Session authentication that enforces CSRF even for anonymous requests.

    DRF normally checks CSRF only for already-signed-in users. The login
    endpoint needs the check too, otherwise an attacker's page could sign a
    victim into the attacker's account ("login CSRF").
    """

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            self.enforce_csrf(request)
        return result
