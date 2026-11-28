from datetime import date, datetime, time, timedelta

import pytest
from django.core.files.base import ContentFile
from django.utils import timezone
from rest_framework.test import APIClient

from apps.academics.models import AcademicSession, Department, Room
from apps.accounts.models import StudentProfile, TeacherProfile, User
from apps.internships.models import Company, Document, Internship

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


@pytest.fixture(autouse=True)
def _settings(settings, tmp_path):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.MEDIA_ROOT = tmp_path
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": {"auth": "1000/min"}}


@pytest.fixture
def today():
    return timezone.localdate()


@pytest.fixture
def session(db, today):
    return AcademicSession.objects.create(
        label="Test", start_date=date(today.year - 1, 9, 1), end_date=date(today.year + 1, 8, 31), is_current=True,
        declaration_deadline=today + timedelta(days=10), report_deadline=today + timedelta(days=20),
        defense_start=today + timedelta(days=1), defense_end=today + timedelta(days=15),
    )


@pytest.fixture
def dept(db):
    return Department.objects.create(code="GI", name="Génie Informatique")


@pytest.fixture
def rooms(db):
    return [Room.objects.create(name="A1"), Room.objects.create(name="A2")]


@pytest.fixture
def admin_user(db):
    return User.objects.create_superuser("admin@t.local", "Passw0rd!x")


def make_teacher(n, dept=None, specialties=None, cap=5):
    u = User.objects.create_user(f"t{n}@t.local", "Passw0rd!x", first_name=f"T{n}", last_name="Prof", role="TEACHER")
    return TeacherProfile.objects.create(user=u, department=dept, specialties=specialties or [], max_supervisions=cap)


def make_student(n, dept=None):
    u = User.objects.create_user(f"s{n}@t.local", "Passw0rd!x", first_name=f"S{n}", last_name="Etu", role="STUDENT")
    StudentProfile.objects.create(user=u, student_number=f"N{n}", department=dept, onboarding_completed=True)
    return u


@pytest.fixture
def teachers(db, dept):
    return [make_teacher(1, dept, ["web", "django"]), make_teacher(2, dept, ["ml"]), make_teacher(3, None, ["web"]),
            make_teacher(4, dept, [])]


@pytest.fixture
def student(db, dept):
    return make_student(1, dept)


def complete_internship(student, session, status=Internship.Status.DRAFT, supervisor=None, tags=None):
    company = Company.objects.get_or_create(name="ACME", city="Rabat")[0]
    i = Internship.objects.create(
        student=student, session=session, company=company, title="Sujet", host_name="H", host_email="h@acme.test",
        start_date=session.start_date, end_date=session.end_date, status=status, supervisor=supervisor,
        tags=tags or [],
    )
    d = Document(internship=i, kind=Document.Kind.CONVENTION, original_name="c.pdf", size=len(PDF))
    d.file.save("c.pdf", ContentFile(PDF), save=True)
    return i


@pytest.fixture
def internship(student, session):
    return complete_internship(student, session)


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


def slot(session, day_offset=1, hour=9, minutes=45):
    start = timezone.make_aware(datetime.combine(session.defense_start + timedelta(days=day_offset - 1), time(hour)))
    return start, start + timedelta(minutes=minutes)
