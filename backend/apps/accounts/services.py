import csv
import io

from django.contrib.auth.tokens import default_token_generator
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode

from apps.academics.models import Department
from apps.common.exceptions import ServiceError

from .emails import send_invite
from .models import StudentProfile, User

CSV_COLUMNS = ["student_number", "first_name", "last_name", "email", "level", "department", "program"]


def invite(user):
    sent = send_invite(user)
    user.invited_at = timezone.now()
    user.save(update_fields=["invited_at"])
    return sent


@transaction.atomic
def create_student(*, email, first_name, last_name, student_number, level="PFE",
                   department=None, program="", send_invitation=True, is_active=True):
    email = email.strip().lower()
    if User.objects.filter(email=email).exists():
        raise ServiceError(f"Un compte existe déjà pour {email}.")
    if StudentProfile.objects.filter(student_number=student_number).exists():
        raise ServiceError(f"Le matricule {student_number} existe déjà.")
    user = User.objects.create_user(
        email=email, first_name=first_name, last_name=last_name,
        role=User.Role.STUDENT, is_active=is_active,
    )
    StudentProfile.objects.create(
        user=user, student_number=student_number, level=level or "PFE",
        department=department, program=program or "",
    )
    if send_invitation and is_active:
        transaction.on_commit(lambda: invite(user))
    return user


def import_students_csv(uploaded_file, *, send_invitation=True):
    """CSV columns: student_number,first_name,last_name,email,level,department,program
    (comma or semicolon separated, header required). Returns a report."""
    raw = uploaded_file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    dialect = csv.Sniffer().sniff(text.splitlines()[0], delimiters=",;") if text.strip() else csv.excel
    reader = csv.DictReader(io.StringIO(text), dialect=dialect)
    missing = {"student_number", "first_name", "last_name", "email"} - set(reader.fieldnames or [])
    if missing:
        raise ServiceError(f"Colonnes manquantes : {', '.join(sorted(missing))}")

    departments = {d.code.upper(): d for d in Department.objects.all()}
    report = {"created": 0, "skipped": 0, "errors": []}
    for line_no, row in enumerate(reader, start=2):
        row = {k: (v or "").strip() for k, v in row.items() if k}
        if not row.get("email"):
            continue
        level = (row.get("level") or "PFE").upper()
        if level not in StudentProfile.Level.values:
            report["errors"].append({"line": line_no, "error": f"Niveau inconnu : {level}"})
            continue
        dept_code = (row.get("department") or "").upper()
        if dept_code and dept_code not in departments:
            report["errors"].append({"line": line_no, "error": f"Département inconnu : {dept_code}"})
            continue
        try:
            create_student(
                email=row["email"], first_name=row["first_name"], last_name=row["last_name"],
                student_number=row["student_number"], level=level,
                department=departments.get(dept_code), program=row.get("program", ""),
                send_invitation=send_invitation,
            )
            report["created"] += 1
        except ServiceError as e:
            report["skipped"] += 1
            report["errors"].append({"line": line_no, "error": e.message})
    return report


def user_from_token(uidb64, token):
    try:
        user = User.objects.get(pk=force_str(urlsafe_base64_decode(uidb64)))
    except (User.DoesNotExist, ValueError, TypeError, OverflowError):
        user = None
    if user is None or not default_token_generator.check_token(user, token):
        raise ServiceError("Lien invalide ou expiré.")
    return user


def set_password_from_token(uidb64, token, password):
    user = user_from_token(uidb64, token)
    if not user.is_active:
        raise ServiceError("Ce compte n'est pas encore approuvé.")
    user.set_password(password)
    user.save(update_fields=["password"])
    return user


@transaction.atomic
def approve_access_request(user):
    if user.is_active:
        raise ServiceError("Ce compte est déjà actif.")
    user.is_active = True
    user.save(update_fields=["is_active"])
    transaction.on_commit(lambda: invite(user))
    return user
