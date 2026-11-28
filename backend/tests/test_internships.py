from datetime import timedelta

import pytest
from django.core import mail

from apps.common.exceptions import ServiceError
from apps.internships import services
from apps.internships.models import Document, Internship
from apps.notifications.models import Notification

from .conftest import client_for, complete_internship, make_student, make_teacher

S = Internship.Status


def test_full_happy_path(internship, admin_user, teachers, student, django_capture_on_commit_callbacks):
    with django_capture_on_commit_callbacks(execute=True):
        services.submit(internship, student)
        services.validate(internship, admin_user)
        services.assign_supervisor(internship, teachers[0], admin_user)
    internship.refresh_from_db()
    assert internship.status == S.IN_PROGRESS
    assert internship.supervisor == teachers[0]
    assert [h.to_status for h in internship.history.all()] == [S.SUBMITTED, S.VALIDATED, S.IN_PROGRESS]
    assert internship.documents.get(kind="CONVENTION").status == Document.Status.ACCEPTED
    assert Notification.objects.filter(user=student).count() == 2
    assert any(teachers[0].user.email in m.to for m in mail.outbox)


def test_submit_requires_complete_file(student, session):
    i = Internship.objects.create(student=student, session=session)
    with pytest.raises(ServiceError) as e:
        services.submit(i, student)
    assert "Convention de stage (PDF)" in e.value.errors
    assert "Sujet" in e.value.errors


def test_submit_after_deadline_refused(internship, student, session, today):
    session.declaration_deadline = today - timedelta(days=1)
    session.save()
    with pytest.raises(ServiceError, match="date limite"):
        services.submit(internship, student)


@pytest.mark.parametrize("bad", [
    lambda i, a, t: services.validate(i, a),            # DRAFT -> VALIDATED
    lambda i, a, t: services.assign_supervisor(i, t, a),  # not validated yet
    lambda i, a, t: services.submit_report(i, a),
])
def test_forbidden_transitions(internship, admin_user, teachers, bad):
    with pytest.raises(ServiceError):
        bad(internship, admin_user, teachers[0])


def test_reject_requires_reason_and_allows_resubmit(internship, admin_user, student):
    services.submit(internship, student)
    with pytest.raises(ServiceError):
        services.reject(internship, admin_user, " ")
    services.reject(internship, admin_user, "Convention non signée")
    assert internship.status == S.REJECTED and internship.rejection_reason
    services.submit(internship, student)
    assert internship.status == S.SUBMITTED and internship.rejection_reason == ""


def test_capacity_blocks_assignment_unless_forced(session, admin_user, dept):
    teacher = make_teacher(9, dept, cap=1)
    a = complete_internship(make_student(10), session, S.VALIDATED)
    b = complete_internship(make_student(11), session, S.VALIDATED)
    services.assign_supervisor(a, teacher, admin_user)
    with pytest.raises(ServiceError):
        services.assign_supervisor(b, teacher, admin_user)
    services.assign_supervisor(b, teacher, admin_user, force=True)
    assert b.supervisor == teacher


def test_suggestions_rank_specialty_then_load(session, teachers, admin_user, student):
    i = complete_internship(student, session, S.VALIDATED, tags=["web", "django"])
    ranked = services.suggest_supervisors(i)
    assert ranked[0]["teacher"] == teachers[0]  # 2 matches + same department
    assert ranked[0]["matches"] == ["django", "web"]
    # Full teachers are excluded.
    teachers[0].max_supervisions = 0
    teachers[0].save()
    assert teachers[0] not in [r["teacher"] for r in services.suggest_supervisors(i)]


def test_student_sees_only_own_internship(internship, session, dept):
    other = make_student(2, dept)
    res = client_for(other).get(f"/api/internships/{internship.pk}/")
    assert res.status_code == 404
    assert client_for(internship.student).get(f"/api/internships/{internship.pk}/").status_code == 200


def test_student_cannot_validate_or_edit_after_submit(internship, student):
    c = client_for(student)
    assert c.post(f"/api/internships/{internship.pk}/validate/").status_code == 403
    services.submit(internship, student)
    res = c.patch(f"/api/internships/{internship.pk}/", {"title": "Nouveau"}, format="json")
    assert res.status_code == 400


def test_teacher_sees_only_supervised(session, teachers, admin_user):
    mine = complete_internship(make_student(20), session, S.IN_PROGRESS, supervisor=teachers[0])
    complete_internship(make_student(21), session, S.IN_PROGRESS, supervisor=teachers[1])
    res = client_for(teachers[0].user).get("/api/internships/")
    assert [r["id"] for r in res.json()] == [mine.pk]


def test_upload_rejects_non_pdf(internship, student):
    from django.core.files.uploadedfile import SimpleUploadedFile

    f = SimpleUploadedFile("evil.pdf", b"MZ not a pdf", content_type="application/pdf")
    res = client_for(student).post("/api/documents/", {"internship": internship.pk, "kind": "OTHER", "file": f})
    assert res.status_code == 400
