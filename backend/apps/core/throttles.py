from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle


class SearchIpThrottle(SimpleRateThrottle):
    """Limits public search requests per client address."""

    scope = "search_ip"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class SignupIpThrottle(SimpleRateThrottle):
    """Limits account creation per client address."""

    scope = "signup_ip"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class RosterImportThrottle(UserRateThrottle):
    """Limits roster file uploads per signed-in user."""

    scope = "roster_import"
