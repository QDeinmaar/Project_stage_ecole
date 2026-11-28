from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.academics.models import AcademicSession
from apps.accounts.models import User
from apps.internships.models import Internship
from apps.notifications.models import Notification
from apps.notifications.services import notify


class Command(BaseCommand):
    help = "Send deadline reminders (run daily by cron, or by hand during the demo)."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=7, help="Remind when a deadline is within N days")

    def handle(self, *args, days, **options):
        session = AcademicSession.current()
        if not session:
            self.stdout.write("No current session.")
            return
        today = timezone.localdate()
        sent = 0

        def remind(users, title, body, link):
            nonlocal sent
            already = set(Notification.objects.filter(title=title, created_at__date=today).values_list("user_id", flat=True))
            users = [u for u in users if u.pk not in already]
            if users:
                notify(users, title, body, link)
                sent += len(users)

        if today <= session.declaration_deadline <= today + timedelta(days=days):
            left = (session.declaration_deadline - today).days
            late_students = User.objects.filter(role="STUDENT", is_active=True).exclude(
                internships__session=session,
                internships__status__in=["SUBMITTED", "VALIDATED", "IN_PROGRESS", "REPORT_SUBMITTED",
                                         "DEFENSE_SCHEDULED", "DEFENDED"],
            )
            remind(list(late_students), "Rappel : déclaration de stage",
                   f"Il reste {left} jour(s) pour soumettre votre déclaration de stage "
                   f"(date limite : {session.declaration_deadline:%d/%m/%Y}).", "/student/internship")

        if today <= session.report_deadline <= today + timedelta(days=days):
            left = (session.report_deadline - today).days
            students = [i.student for i in Internship.objects.filter(session=session, status="IN_PROGRESS").select_related("student")]
            remind(students, "Rappel : dépôt du rapport",
                   f"Il reste {left} jour(s) pour déposer votre rapport "
                   f"(date limite : {session.report_deadline:%d/%m/%Y}).", "/student/internship")

        self.stdout.write(self.style.SUCCESS(f"{sent} reminder(s) sent."))
