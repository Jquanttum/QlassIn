import getpass

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from apps.institutions.models import Institution, Membership


class Command(BaseCommand):
    help = "DEVELOPMENT ONLY: create a lecturer test account in a Test University."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--name", default="Test Lecturer")

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError("This command only runs when DJANGO_DEBUG=True.")

        email = options["email"].strip().lower()
        user_model = get_user_model()
        if user_model.objects.filter(email__iexact=email).exists():
            raise CommandError("A user with that email already exists.")

        password = getpass.getpass("Password (hidden): ")
        if password != getpass.getpass("Repeat password: "):
            raise CommandError("The passwords did not match.")

        candidate = user_model(username=email, email=email, full_name=options["name"])
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            raise CommandError(" ".join(exc.messages))

        institution, _ = Institution.objects.get_or_create(
            code="test-university",
            defaults={"name": "Test University", "timezone": "Africa/Accra"},
        )
        user = user_model.objects.create_user(
            username=email, password=password, email=email, full_name=options["name"]
        )
        Membership.objects.create(
            user=user, institution=institution, role=Membership.Role.LECTURER
        )
        self.stdout.write(self.style.SUCCESS(f"Created lecturer {email} in {institution.name}."))
