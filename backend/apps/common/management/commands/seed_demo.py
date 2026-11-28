import random
from datetime import date, datetime, time, timedelta

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.academics.models import AcademicSession, Department, Room
from apps.accounts.models import StudentProfile, TeacherProfile, User
from apps.defenses.models import Defense, JuryMember
from apps.internships.models import Company, Document, Internship, StatusHistory
from apps.notifications.models import Notification

PASSWORD = "Demo2026!"
S = Internship.Status

# Path from DRAFT to each target status, used to write a realistic history.
PATHS = {
    S.DRAFT: [],
    S.SUBMITTED: [S.SUBMITTED],
    S.REJECTED: [S.SUBMITTED, S.REJECTED],
    S.VALIDATED: [S.SUBMITTED, S.VALIDATED],
    S.IN_PROGRESS: [S.SUBMITTED, S.VALIDATED, S.IN_PROGRESS],
    S.REPORT_SUBMITTED: [S.SUBMITTED, S.VALIDATED, S.IN_PROGRESS, S.REPORT_SUBMITTED],
    S.DEFENSE_SCHEDULED: [S.SUBMITTED, S.VALIDATED, S.IN_PROGRESS, S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED],
    S.DEFENDED: [S.SUBMITTED, S.VALIDATED, S.IN_PROGRESS, S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED, S.DEFENDED],
}

FIRST = ["Yassine", "Sara", "Omar", "Aya", "Anas", "Khadija", "Ilyas", "Meryem", "Adam", "Hiba", "Karim",
         "Zineb", "Reda", "Lina", "Othmane", "Rim", "Ayoub", "Ghita", "Soufiane", "Douae", "Walid", "Nada",
         "Amine", "Chaimae", "Bilal", "Yasmine"]
LAST = ["Alaoui", "Bennani", "Chraibi", "Dahbi", "El Amrani", "Fassi", "Guessous", "Hajji", "Idrissi", "Jabri",
        "Kabbaj", "Lamrani", "Mansouri", "Naciri", "Ouazzani", "Rami", "Sqalli", "Tahiri", "Usmani", "Wahbi",
        "Yacoubi", "Zerouali", "Amrani", "Belkadi", "Cherkaoui", "Daoudi"]
TEACHERS = [
    ("Nadia", "Benjelloun", "GI", ["web", "react", "django"], 6),
    ("Hassan", "El Idrissi", "GD", ["data", "ml", "python"], 6),
    ("Fatima", "Zahraoui", "GI", ["réseaux", "sécurité", "cloud"], 5),
    ("Rachid", "Moussaoui", "GI", ["java", "spring", "microservices"], 6),
    ("Leila", "Saadi", "GI", ["mobile", "flutter", "android"], 4),
    ("Youssef", "Berrada", "GD", ["erp", "bi", "sql"], 5),
]
COMPANIES = [
    ("Atlas Digital", "Casablanca", "Services numériques"),
    ("Maghreb Data Labs", "Rabat", "Data & IA"),
    ("Casa Cloud Services", "Casablanca", "Cloud"),
    ("Rabat Fintech", "Rabat", "Finance"),
    ("Tanger Logistics Systems", "Tanger", "Logistique"),
    ("Sahara Energy IT", "Marrakech", "Énergie"),
    ("Medina Soft", "Fès", "Édition logicielle"),
    ("Oasis Mobile", "Agadir", "Télécom"),
]
SUBJECTS = [
    ("Plateforme web de gestion des réclamations clients", ["web", "react", "django"]),
    ("Prédiction du churn client par apprentissage automatique", ["data", "ml", "python"]),
    ("Migration d'une infrastructure vers Kubernetes", ["cloud", "sécurité"]),
    ("Refonte d'un monolithe en microservices Spring Boot", ["java", "spring", "microservices"]),
    ("Application mobile de suivi de livraisons", ["mobile", "flutter"]),
    ("Tableau de bord BI pour la direction commerciale", ["bi", "sql"]),
    ("Détection de fraude sur les transactions bancaires", ["ml", "python", "data"]),
    ("Portail RH avec authentification centralisée", ["web", "sécurité"]),
    ("Système de recommandation de produits", ["ml", "data"]),
    ("Supervision réseau et alerting temps réel", ["réseaux", "cloud"]),
]
# Status of student N (1-based). student4 has not completed onboarding; 5-6 have no internship yet.
STATUS_PLAN = {
    1: S.DRAFT, 2: S.IN_PROGRESS, 3: S.DEFENSE_SCHEDULED, 4: None, 5: None, 6: None,
    7: S.DRAFT, 8: S.DRAFT, 9: S.REJECTED, 10: S.REJECTED, 11: S.SUBMITTED, 12: S.SUBMITTED, 13: S.SUBMITTED,
    14: S.VALIDATED, 15: S.VALIDATED, 16: S.IN_PROGRESS, 17: S.IN_PROGRESS, 18: S.IN_PROGRESS,
    19: S.REPORT_SUBMITTED, 20: S.REPORT_SUBMITTED, 21: S.REPORT_SUBMITTED,
    22: S.DEFENSE_SCHEDULED, 23: S.DEFENSE_SCHEDULED, 24: S.DEFENSE_SCHEDULED, 25: S.DEFENDED,
}


def simple_pdf(text):
    """Minimal valid one-page PDF, used when WeasyPrint's system libraries are missing."""
    text = text.encode("latin-1", "replace").decode("latin-1").replace("(", "[").replace(")", "]")
    stream = f"BT /F1 20 Tf 72 760 Td ({text}) Tj ET".encode("latin-1")
    nl = b"\n"
    objs = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
            b"/Resources << /Font << /F1 5 0 R >> >> >>",
            b"<< /Length " + str(len(stream)).encode() + b" >>" + nl + b"stream" + nl + stream + nl + b"endstream",
            b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    out, offsets = bytearray(b"%PDF-1.4" + nl), []
    for i, body in enumerate(objs, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj".encode() + nl + body + nl + b"endobj" + nl
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def make_pdf(title, subtitle):
    try:
        from weasyprint import HTML
    except (ImportError, OSError):
        return simple_pdf(f"{title} - document de demonstration")
    return HTML(string=f"<h1 style='font-family:DejaVu Sans'>{title}</h1><p style='font-family:DejaVu Sans'>"
                       f"{subtitle}</p><p style='font-family:DejaVu Sans;color:#888'>Document de démonstration.</p>"
                ).write_pdf()


class Command(BaseCommand):
    help = "Create a complete demo dataset (idempotent). Use --reset to wipe and recreate."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete ALL data before seeding")

    def handle(self, *args, reset=False, **options):
        if reset:
            call_command("flush", "--noinput")
            self.stdout.write(self.style.WARNING("Database flushed."))
        if User.objects.filter(email="admin@demo.local").exists():
            self.stdout.write("Demo data already present (use --reset to recreate).")
            self.print_logins()
            return
        random.seed(42)
        with transaction.atomic():
            self.seed()
        self.print_logins()

    def seed(self):
        today = timezone.localdate()
        y = today.year if today.month >= 9 else today.year - 1
        session = AcademicSession.objects.create(
            label=f"Stages {y}-{y + 1}", start_date=date(y, 9, 1), end_date=date(y + 1, 8, 31), is_current=True,
            declaration_deadline=today + timedelta(days=3), report_deadline=today + timedelta(days=5),
            defense_start=self.last_weekday(today) - timedelta(days=1), defense_end=today + timedelta(days=21),
        )
        gi = Department.objects.create(code="GI", name="Génie Informatique")
        gd = Department.objects.create(code="GD", name="Génie des Données")
        depts = {"GI": gi, "GD": gd}
        rooms = [Room.objects.create(name=n, building=b, capacity=c)
                 for n, b, c in [("A101", "Bloc A", 30), ("A102", "Bloc A", 30), ("B201", "Bloc B", 50)]]

        admin = User.objects.create_superuser("admin@demo.local", PASSWORD, first_name="Samira",
                                              last_name="Coordinatrice")
        teachers = []
        for i, (fn, ln, d, spec, cap) in enumerate(TEACHERS, start=1):
            u = User.objects.create_user(f"teacher{i}@demo.local", PASSWORD, first_name=fn, last_name=ln,
                                         role=User.Role.TEACHER)
            teachers.append(TeacherProfile.objects.create(user=u, department=depts[d], specialties=spec,
                                                          max_supervisions=cap))
        companies = [Company.objects.create(name=n, city=c, sector=s,
                                            website=f"https://{n.lower().replace(' ', '')}.example")
                     for n, c, s in COMPANIES]
        pdfs = {
            Document.Kind.CONVENTION: make_pdf("Convention de stage", "Signée par l'entreprise et l'école."),
            Document.Kind.ATTESTATION: make_pdf("Attestation de stage", "Délivrée par l'entreprise."),
            Document.Kind.REPORT: make_pdf("Rapport de stage", "Rapport final du projet."),
        }

        defense_slots = self.defense_slots(today, rooms)
        for n in range(1, 27):
            fn, ln = FIRST[n - 1], LAST[n - 1]
            dept = gi if n % 3 else gd
            u = User.objects.create_user(f"student{n}@demo.local", PASSWORD if n != 26 else None,
                                         first_name=fn, last_name=ln, role=User.Role.STUDENT,
                                         invited_at=timezone.now() - timedelta(days=30))
            StudentProfile.objects.create(
                user=u, student_number=f"E2026{n:03d}", level="PFA" if n % 5 == 0 else "PFE", department=dept,
                program="Génie Logiciel" if dept == gi else "Data Science", phone=f"+212 6 12 34 {n:02d} {n:02d}",
                onboarding_completed=n not in (4, 26),
            )
            status = STATUS_PLAN.get(n)
            if status is not None:
                self.make_internship(n, u, session, status, companies, teachers, pdfs, admin, today, defense_slots)

        # Pending access request (student not in the imported list).
        pending = User.objects.create_user("pending.student@demo.local", first_name="Ali", last_name="Benali",
                                           role=User.Role.STUDENT, is_active=False)
        StudentProfile.objects.create(user=pending, student_number="E2026900")

        Notification.objects.bulk_create([
            Notification(user=admin, title="Nouveau stage à valider", body="3 déclarations attendent votre validation.",
                         link="/admin/internships?status=SUBMITTED"),
            Notification(user=admin, title="Demande d'accès", body="Ali Benali demande un accès à la plateforme.",
                         link="/admin/students"),
            Notification(user=teachers[0].user, title="Nouvel étudiant à encadrer",
                         body=f"{FIRST[1]} {LAST[1]} vous a été affecté(e).", link="/teacher"),
        ])

    def defense_slots(self, today, rooms):
        """Defense week: the first three weekdays starting a week from today, 4 slots per day."""
        days, d = [], today + timedelta(days=7)
        while len(days) < 3:
            if d.weekday() < 5:
                days.append(d)
            d += timedelta(days=1)
        return iter([(day, hour) for day in days for hour in (9, 10, 11, 14)])

    def make_internship(self, n, student, session, status, companies, teachers, pdfs, admin, today, slots):
        title, tags = SUBJECTS[n % len(SUBJECTS)]
        company = companies[n % len(companies)]
        future = status == S.DRAFT
        internship = Internship.objects.create(
            student=student, session=session, type=student.student_profile.level, company=company,
            host_name=f"M. {LAST[(n + 7) % len(LAST)]}", host_position="Chef de projet",
            host_email=f"tuteur{n}@{company.name.lower().replace(' ', '')}.example", host_phone="+212 5 22 00 00 00",
            title=title, description=f"{title}. Analyse du besoin, conception, développement et mise en production.",
            tags=tags,
            start_date=today + timedelta(days=10) if future else today - timedelta(days=100),
            end_date=today + timedelta(days=130) if future else today + timedelta(days=5),
        )
        if n not in (7,):  # student7's draft is missing its convention to show the checklist
            self.add_doc(internship, Document.Kind.CONVENTION, pdfs, student,
                         status=Document.Status.ACCEPTED if status not in (S.DRAFT, S.SUBMITTED, S.REJECTED)
                         else Document.Status.PENDING)

        # Assign a supervisor whose specialty matches, with spare capacity.
        if status in (S.IN_PROGRESS, S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED, S.DEFENDED):
            supervisor = teachers[0] if n == 2 else self.pick_supervisor(teachers, tags, session)
            internship.supervisor = supervisor
        if status in (S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED, S.DEFENDED):
            self.add_doc(internship, Document.Kind.REPORT, pdfs, student)
            self.add_doc(internship, Document.Kind.ATTESTATION, pdfs, student, status=Document.Status.ACCEPTED)

        when = timezone.now() - timedelta(days=40)
        prev = S.DRAFT
        for step in PATHS[status]:
            note = ""
            if step == S.REJECTED:
                note = "La convention n'est pas signée par l'entreprise."
                internship.rejection_reason = note
            if step == S.IN_PROGRESS and internship.supervisor:
                note = f"Encadrant : {internship.supervisor.user.full_name}"
            h = StatusHistory.objects.create(internship=internship, from_status=prev, to_status=step, by=admin
                                             if step not in (S.SUBMITTED, S.REPORT_SUBMITTED) else student, note=note)
            StatusHistory.objects.filter(pk=h.pk).update(at=when)
            when += timedelta(days=5)
            prev = step
        internship.status = status
        internship.save()

        if status in (S.DEFENSE_SCHEDULED, S.DEFENDED):
            if status == S.DEFENDED:
                day, hour = self.last_weekday(today), 10
            else:
                day, hour = next(slots)
            start = timezone.make_aware(datetime.combine(day, time(hour, 0)))
            others = [t for t in teachers if t != internship.supervisor]
            president, rapporteur = others[n % len(others)], others[(n + 1) % len(others)]
            defense = Defense.objects.create(
                internship=internship, room=Room.objects.order_by("name")[n % 3], starts_at=start,
                ends_at=start + timedelta(minutes=45),
                status=Defense.Status.DONE if status == S.DEFENDED else Defense.Status.PLANNED,
                grade=16.5 if status == S.DEFENDED else None,
            )
            JuryMember.objects.bulk_create([
                JuryMember(defense=defense, teacher=president, role=JuryMember.Role.PRESIDENT),
                JuryMember(defense=defense, teacher=rapporteur, role=JuryMember.Role.RAPPORTEUR),
                JuryMember(defense=defense, teacher=internship.supervisor, role=JuryMember.Role.SUPERVISOR),
            ])

    @staticmethod
    def last_weekday(today):
        d = today - timedelta(days=1)
        while d.weekday() >= 5:
            d -= timedelta(days=1)
        return d

    def pick_supervisor(self, teachers, tags, session):
        def load(t):
            return Internship.objects.filter(session=session, supervisor=t).count()

        candidates = [t for t in teachers if load(t) < t.max_supervisions - 1]
        candidates.sort(key=lambda t: (-len(set(tags) & set(t.specialties)), load(t)))
        return candidates[0]

    def add_doc(self, internship, kind, pdfs, user, status=Document.Status.PENDING):
        doc = Document(internship=internship, kind=kind, original_name=f"{kind.lower()}.pdf",
                       size=len(pdfs[kind]), uploaded_by=user, status=status)
        doc.file.save(f"{kind.lower()}.pdf", ContentFile(pdfs[kind]), save=False)
        doc.save()

    def print_logins(self):
        self.stdout.write(self.style.SUCCESS("\nDemo ready. Password for every account: " + PASSWORD))
        rows = [
            ("Admin", "admin@demo.local", "Validation, affectation, planning, exports"),
            ("Enseignant", "teacher1@demo.local", "Encadre student2, jury de soutenances"),
            ("Étudiant", "student1@demo.local", "Brouillon complet, prêt à soumettre"),
            ("Étudiant", "student2@demo.local", "Stage en cours, peut déposer son rapport"),
            ("Étudiant", "student3@demo.local", "Soutenance planifiée"),
            ("Étudiant", "student4@demo.local", "Premier login : onboarding"),
        ]
        for role, email, what in rows:
            self.stdout.write(f"  {role:<11} {email:<24} {what}")
        self.stdout.write("  App http://localhost:5173 · API docs http://localhost:8000/api/docs/ · "
                          "Emails http://localhost:8025\n")
