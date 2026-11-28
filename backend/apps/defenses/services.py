from dataclasses import dataclass

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common.exceptions import ServiceError
from apps.internships import services as internship_services
from apps.internships.models import Document, Internship
from apps.notifications.services import notify

from .models import Defense, JuryMember

S = Internship.Status
SCHEDULABLE = (S.IN_PROGRESS, S.REPORT_SUBMITTED, S.DEFENSE_SCHEDULED)
MIN_MINUTES, MAX_MINUTES = 20, 180


@dataclass
class Conflict:
    code: str
    message: str


def build_jury(internship, president, rapporteur):
    jury = [(president, JuryMember.Role.PRESIDENT), (rapporteur, JuryMember.Role.RAPPORTEUR)]
    if internship.supervisor:
        jury.append((internship.supervisor, JuryMember.Role.SUPERVISOR))
    return jury


def check_conflicts(internship, room, starts_at, ends_at, jury, exclude_defense_id=None):
    """Return every rule the proposed slot breaks. Empty list = the slot is valid."""
    conflicts = []
    session = internship.session

    if internship.status not in SCHEDULABLE:
        conflicts.append(Conflict("status", f"Stage non planifiable (statut : {internship.get_status_display()})."))
    if ends_at <= starts_at:
        conflicts.append(Conflict("time", "L'heure de fin doit être après l'heure de début."))
    else:
        minutes = (ends_at - starts_at).total_seconds() / 60
        if not MIN_MINUTES <= minutes <= MAX_MINUTES:
            conflicts.append(Conflict("duration", f"Durée entre {MIN_MINUTES} et {MAX_MINUTES} minutes."))
    local_start = timezone.localtime(starts_at).date()
    if not session.defense_start <= local_start <= session.defense_end:
        conflicts.append(Conflict("window", f"Hors période de soutenances "
                                            f"({session.defense_start:%d/%m} - {session.defense_end:%d/%m})."))
    if not room.is_active:
        conflicts.append(Conflict("room_inactive", f"La salle {room.name} est désactivée."))

    if not internship.supervisor:
        conflicts.append(Conflict("supervisor", "Aucun encadrant académique affecté : il doit faire partie du jury."))
    teachers = [t for t, _ in jury if t is not None]
    if len([t for t, r in jury if r != JuryMember.Role.SUPERVISOR and t]) < 2:
        conflicts.append(Conflict("jury_incomplete", "Le jury doit avoir un président et un rapporteur."))
    if len({t.pk for t in teachers}) != len(teachers):
        conflicts.append(Conflict("jury_duplicate", "Un enseignant ne peut occuper qu'un seul rôle dans le jury."))

    overlapping = Defense.objects.exclude(status=Defense.Status.CANCELLED).filter(
        starts_at__lt=ends_at, ends_at__gt=starts_at
    )
    if exclude_defense_id:
        overlapping = overlapping.exclude(pk=exclude_defense_id)

    clash = overlapping.filter(room=room).select_related("internship__student").first()
    if clash:
        conflicts.append(Conflict("room", f"Salle {room.name} occupée ({clash.internship.student.full_name}, "
                                          f"{timezone.localtime(clash.starts_at):%H:%M}-"
                                          f"{timezone.localtime(clash.ends_at):%H:%M})."))
    for teacher in teachers:
        busy = overlapping.filter(jury__teacher=teacher).select_related("room").first()
        if busy:
            conflicts.append(Conflict("teacher", f"{teacher.user.full_name} est déjà dans un jury à "
                                                 f"{timezone.localtime(busy.starts_at):%H:%M} (salle {busy.room.name})."))
    return conflicts


def _raise_if_conflicts(conflicts):
    if conflicts:
        raise ServiceError("Créneau impossible.", errors=[c.message for c in conflicts])


def _save_jury(defense, jury):
    defense.jury.all().delete()
    JuryMember.objects.bulk_create([JuryMember(defense=defense, teacher=t, role=r) for t, r in jury])


def _jury_users(defense):
    return [j.teacher.user for j in defense.jury.select_related("teacher__user")]


@transaction.atomic
def schedule(internship, room, starts_at, ends_at, president, rapporteur, by):
    existing = Defense.objects.filter(internship=internship).first()
    if existing and existing.status != Defense.Status.CANCELLED:
        raise ServiceError("Une soutenance existe déjà pour ce stage : modifiez-la.")
    jury = build_jury(internship, president, rapporteur)
    _raise_if_conflicts(check_conflicts(internship, room, starts_at, ends_at, jury,
                                        exclude_defense_id=existing.pk if existing else None))
    try:
        with transaction.atomic():
            defense = existing or Defense(internship=internship)
            defense.room, defense.starts_at, defense.ends_at = room, starts_at, ends_at
            defense.status, defense.grade, defense.created_by = Defense.Status.PLANNED, None, by
            defense.save()
    except IntegrityError:
        raise ServiceError("Créneau impossible.", errors=["La salle vient d'être réservée sur ce créneau."])
    _save_jury(defense, jury)
    if internship.status != S.DEFENSE_SCHEDULED:
        internship_services.transition(internship, S.DEFENSE_SCHEDULED, by)
    when = f"{timezone.localtime(starts_at):%d/%m/%Y à %H:%M}, salle {room.name}"
    notify(internship.student, "Votre soutenance est planifiée", f"Soutenance le {when}.", "/student")
    notify(_jury_users(defense), "Nouvelle soutenance dans votre agenda",
           f"{internship.student.full_name} - « {internship.title} » le {when}.", "/teacher/defenses")
    return defense


@transaction.atomic
def reschedule(defense, room, starts_at, ends_at, president, rapporteur, by):
    if defense.status != Defense.Status.PLANNED:
        raise ServiceError("Seule une soutenance planifiée peut être modifiée.")
    internship = defense.internship
    old_users = set(_jury_users(defense))
    jury = build_jury(internship, president, rapporteur)
    _raise_if_conflicts(check_conflicts(internship, room, starts_at, ends_at, jury, exclude_defense_id=defense.pk))
    try:
        with transaction.atomic():
            defense.room, defense.starts_at, defense.ends_at = room, starts_at, ends_at
            defense.save()
    except IntegrityError:
        raise ServiceError("Créneau impossible.", errors=["La salle vient d'être réservée sur ce créneau."])
    _save_jury(defense, jury)
    when = f"{timezone.localtime(starts_at):%d/%m/%Y à %H:%M}, salle {room.name}"
    recipients = set(_jury_users(defense)) | old_users | {internship.student}
    notify(list(recipients), "Soutenance modifiée",
           f"La soutenance de {internship.student.full_name} a lieu désormais le {when}.", "/")
    return defense


@transaction.atomic
def cancel(defense, by, reason=""):
    if defense.status != Defense.Status.PLANNED:
        raise ServiceError("Seule une soutenance planifiée peut être annulée.")
    internship = defense.internship
    recipients = _jury_users(defense) + [internship.student]
    defense.status = Defense.Status.CANCELLED
    defense.save(update_fields=["status", "updated_at"])
    has_report = internship.documents.filter(kind=Document.Kind.REPORT).exists()
    back_to = S.REPORT_SUBMITTED if has_report else S.IN_PROGRESS
    internship_services.transition(internship, back_to, by, f"Soutenance annulée. {reason}".strip())
    notify(recipients, "Soutenance annulée",
           f"La soutenance de {internship.student.full_name} est annulée. {reason}".strip(), "/")
    return defense


@transaction.atomic
def complete(defense, by, grade=None, notes=""):
    if defense.status != Defense.Status.PLANNED:
        raise ServiceError("Cette soutenance n'est pas planifiée.")
    if grade is not None and not 0 <= grade <= 20:
        raise ServiceError("La note doit être comprise entre 0 et 20.")
    defense.status, defense.grade, defense.notes = Defense.Status.DONE, grade, notes
    defense.save()
    internship_services.transition(defense.internship, S.DEFENDED, by)
    notify(defense.internship.student, "Soutenance enregistrée",
           "Votre soutenance a été enregistrée comme effectuée." + (f" Note : {grade}/20." if grade is not None else ""),
           "/student")
    return defense
