from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.models import TeacherProfile
from apps.common.exceptions import ServiceError
from apps.notifications.services import notify, notify_admins

from .models import Document, Internship, StatusHistory

S = Internship.Status

# Allowed transitions of the internship lifecycle.
TRANSITIONS = {
    S.DRAFT: {S.SUBMITTED},
    S.REJECTED: {S.SUBMITTED},
    S.SUBMITTED: {S.VALIDATED, S.REJECTED},
    S.VALIDATED: {S.IN_PROGRESS},
    S.IN_PROGRESS: {S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED},
    S.REPORT_SUBMITTED: {S.DEFENSE_SCHEDULED},
    S.DEFENSE_SCHEDULED: {S.DEFENDED, S.IN_PROGRESS, S.REPORT_SUBMITTED},
    S.DEFENDED: set(),
}


def transition(internship, to_status, by=None, note=""):
    if to_status not in TRANSITIONS[internship.status]:
        raise ServiceError(
            f"Transition impossible : {internship.get_status_display()} → {S(to_status).label}."
        )
    StatusHistory.objects.create(
        internship=internship, from_status=internship.status, to_status=to_status, by=by, note=note
    )
    internship.status = to_status
    internship.save(update_fields=["status", "updated_at"])
    return internship


def missing_for_submission(internship):
    missing = []
    required = {
        "title": "Sujet", "company": "Entreprise", "start_date": "Date de début",
        "end_date": "Date de fin", "host_name": "Encadrant entreprise", "host_email": "Email de l'encadrant",
    }
    for field, label in required.items():
        if not getattr(internship, field):
            missing.append(label)
    has_convention = internship.documents.filter(kind=Document.Kind.CONVENTION).exclude(
        status=Document.Status.REFUSED
    ).exists()
    if not has_convention:
        missing.append("Convention de stage (PDF)")
    return missing


@transaction.atomic
def submit(internship, by):
    missing = missing_for_submission(internship)
    if missing:
        raise ServiceError("Dossier incomplet.", errors=missing)
    if timezone.localdate() > internship.session.declaration_deadline:
        raise ServiceError("La date limite de déclaration est dépassée. Contactez l'administration.")
    transition(internship, S.SUBMITTED, by)
    internship.rejection_reason = ""
    internship.save(update_fields=["rejection_reason"])
    notify_admins(
        "Nouveau stage à valider",
        f"{internship.student.full_name} a soumis « {internship.title} ».",
        f"/admin/internships/{internship.pk}",
    )
    return internship


@transaction.atomic
def validate(internship, by, note=""):
    transition(internship, S.VALIDATED, by, note)
    internship.documents.filter(kind=Document.Kind.CONVENTION, status=Document.Status.PENDING).update(
        status=Document.Status.ACCEPTED, reviewed_by=by, reviewed_at=timezone.now()
    )
    notify(internship.student, "Votre stage a été validé",
           f"Votre stage « {internship.title} » a été validé par l'administration.", "/student/internship")
    return internship


@transaction.atomic
def reject(internship, by, reason):
    if not reason or not reason.strip():
        raise ServiceError("Un motif de refus est obligatoire.")
    transition(internship, S.REJECTED, by, reason)
    internship.rejection_reason = reason
    internship.save(update_fields=["rejection_reason"])
    notify(internship.student, "Votre déclaration de stage a été refusée",
           f"Motif : {reason}\nCorrigez votre dossier puis soumettez-le à nouveau.", "/student/internship")
    return internship


def teacher_load(teacher, session):
    return teacher.supervised_internships.filter(session=session).count()


@transaction.atomic
def assign_supervisor(internship, teacher, by, force=False):
    if internship.status not in (S.VALIDATED, S.IN_PROGRESS, S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED):
        raise ServiceError("Le stage doit être validé avant l'affectation d'un encadrant.")
    if internship.supervisor_id == teacher.pk:
        return internship
    load = teacher_load(teacher, internship.session)
    if load >= teacher.max_supervisions and not force:
        raise ServiceError(
            f"{teacher.user.full_name} encadre déjà {load}/{teacher.max_supervisions} étudiants.",
            errors=["capacity"],
        )
    previous = internship.supervisor
    internship.supervisor = teacher
    internship.save(update_fields=["supervisor", "updated_at"])
    if internship.status == S.VALIDATED:
        transition(internship, S.IN_PROGRESS, by, f"Encadrant : {teacher.user.full_name}")
    else:
        StatusHistory.objects.create(internship=internship, from_status=internship.status,
                                     to_status=internship.status, by=by,
                                     note=f"Encadrant changé : {teacher.user.full_name}")
    notify(internship.student, "Encadrant académique affecté",
           f"{teacher.user.full_name} sera votre encadrant académique.", "/student/internship")
    notify(teacher.user, "Nouvel étudiant à encadrer",
           f"{internship.student.full_name} - « {internship.title} » ({internship.company}).",
           f"/teacher/internships/{internship.pk}")
    if previous:
        notify(previous.user, "Encadrement retiré",
               f"Vous n'encadrez plus {internship.student.full_name}.", "/teacher", email=False)
    return internship


def suggest_supervisors(internship, limit=5):
    """Rank teachers: matching specialties first, then lowest relative load. Full teachers excluded."""
    tags = {t.lower() for t in internship.tags}
    dept_id = getattr(getattr(internship.student, "student_profile", None), "department_id", None)
    teachers = TeacherProfile.objects.select_related("user", "department").annotate(
        load=Count("supervised_internships", filter=Q(supervised_internships__session=internship.session))
    )
    ranked = []
    for t in teachers:
        if t.load >= t.max_supervisions:
            continue
        matches = sorted(tags & {s.lower() for s in t.specialties})
        ratio = t.load / t.max_supervisions if t.max_supervisions else 1
        score = len(matches) * 10 + (3 if dept_id and t.department_id == dept_id else 0) + (1 - ratio) * 5
        ranked.append({"teacher": t, "load": t.load, "matches": matches, "score": round(score, 2)})
    ranked.sort(key=lambda r: (-r["score"], r["load"]))
    return ranked[:limit]


@transaction.atomic
def submit_report(internship, by):
    if internship.status != S.IN_PROGRESS:
        raise ServiceError("Le rapport ne peut être déposé que pour un stage en cours.")
    if not internship.documents.filter(kind=Document.Kind.REPORT).exists():
        raise ServiceError("Téléversez d'abord votre rapport (PDF).")
    late = timezone.localdate() > internship.session.report_deadline
    transition(internship, S.REPORT_SUBMITTED, by, "Dépôt en retard" if late else "")
    if internship.supervisor:
        notify(internship.supervisor.user, "Rapport déposé",
               f"{internship.student.full_name} a déposé son rapport.", f"/teacher/internships/{internship.pk}")
    notify_admins("Rapport déposé", f"{internship.student.full_name} : prêt pour la planification.",
                  f"/admin/internships/{internship.pk}")
    return internship


def can_upload(internship, kind, user):
    if user.role == "ADMIN":
        return True
    if user.role != "STUDENT" or internship.student_id != user.pk:
        return False
    if kind == Document.Kind.REPORT:
        return internship.status in (S.IN_PROGRESS, S.REPORT_SUBMITTED)
    return internship.status != S.DEFENDED


@transaction.atomic
def review_document(document, by, accepted, note=""):
    if not accepted and not note.strip():
        raise ServiceError("Indiquez la raison du refus.")
    document.status = Document.Status.ACCEPTED if accepted else Document.Status.REFUSED
    document.reviewed_by, document.reviewed_at, document.note = by, timezone.now(), note
    document.save()
    if not accepted:
        notify(document.internship.student, f"Document refusé : {document.get_kind_display()}",
               f"Motif : {note}\nMerci de téléverser une nouvelle version.", "/student/internship")
    return document
