from datetime import timedelta

import pytest
from django.db import IntegrityError, transaction

from apps.common.exceptions import ServiceError
from apps.defenses import services
from apps.defenses.models import Defense
from apps.internships.models import Internship

from .conftest import client_for, complete_internship, make_student, slot

S = Internship.Status


@pytest.fixture
def ready(session, teachers):
    return complete_internship(make_student(30), session, S.REPORT_SUBMITTED, supervisor=teachers[0])


@pytest.fixture
def ready2(session, teachers):
    return complete_internship(make_student(31), session, S.REPORT_SUBMITTED, supervisor=teachers[3])


def codes(conflicts):
    return {c.code for c in conflicts}


def test_valid_slot_has_no_conflicts(ready, rooms, teachers, session):
    start, end = slot(session)
    jury = services.build_jury(ready, teachers[1], teachers[2])
    assert services.check_conflicts(ready, rooms[0], start, end, jury) == []


def test_schedule_moves_status_and_builds_jury(ready, rooms, teachers, session, admin_user):
    start, end = slot(session)
    d = services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    ready.refresh_from_db()
    assert ready.status == S.DEFENSE_SCHEDULED
    assert sorted(d.jury.values_list("role", flat=True)) == ["PRESIDENT", "RAPPORTEUR", "SUPERVISOR"]


def test_room_conflict(ready, ready2, rooms, teachers, session, admin_user):
    start, end = slot(session)
    services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    jury = services.build_jury(ready2, teachers[1], teachers[2])
    c = services.check_conflicts(ready2, rooms[0], start, end, jury)
    assert {"room", "teacher"} <= codes(c)


def test_teacher_conflict_in_other_room(ready, ready2, rooms, teachers, session, admin_user):
    start, end = slot(session)
    services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    # teachers[1] presides both, in different rooms, with overlapping times.
    jury = services.build_jury(ready2, teachers[1], teachers[2])
    shift = timedelta(minutes=30)
    c = services.check_conflicts(ready2, rooms[1], start + shift, end + shift, jury)
    assert "teacher" in codes(c) and "room" not in codes(c)


def test_back_to_back_is_allowed(ready, ready2, rooms, teachers, session, admin_user):
    start, end = slot(session)
    services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    services.schedule(ready2, rooms[0], end, end + (end - start), teachers[1], teachers[2], admin_user)
    assert Defense.objects.count() == 2


def test_rules_window_duration_jury(ready, rooms, teachers, session):
    start, end = slot(session, day_offset=40)
    c = services.check_conflicts(ready, rooms[0], start, end, services.build_jury(ready, teachers[1], teachers[1]))
    assert {"window", "jury_duplicate"} <= codes(c)
    start, end = slot(session, minutes=5)
    assert "duration" in codes(services.check_conflicts(ready, rooms[0], start, end,
                                                       services.build_jury(ready, teachers[1], teachers[2])))


def test_supervisor_required(session, rooms, teachers):
    i = complete_internship(make_student(40), session, S.REPORT_SUBMITTED)
    start, end = slot(session)
    assert "supervisor" in codes(services.check_conflicts(i, rooms[0], start, end,
                                                         services.build_jury(i, teachers[1], teachers[2])))


def test_db_exclusion_constraint_blocks_double_booking(ready, ready2, rooms, session):
    start, end = slot(session)
    Defense.objects.create(internship=ready, room=rooms[0], starts_at=start, ends_at=end)
    with pytest.raises(IntegrityError), transaction.atomic():
        Defense.objects.create(internship=ready2, room=rooms[0], starts_at=start, ends_at=end)
    # Cancelled defenses free the room.
    Defense.objects.filter(internship=ready).update(status="CANCELLED")
    Defense.objects.create(internship=ready2, room=rooms[0], starts_at=start, ends_at=end)


def test_cancel_then_reschedule(ready, rooms, teachers, session, admin_user):
    start, end = slot(session)
    d = services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    services.cancel(d, admin_user, "Jury indisponible")
    ready.refresh_from_db()
    assert ready.status == S.IN_PROGRESS  # no report document in this fixture
    ready.status = S.REPORT_SUBMITTED
    ready.save()
    d2 = services.schedule(ready, rooms[1], start, end, teachers[1], teachers[2], admin_user)
    assert d2.pk == d.pk and d2.status == "PLANNED"


def test_complete_by_president_only(ready, rooms, teachers, session, admin_user):
    start, end = slot(session)
    d = services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    assert client_for(teachers[2].user).post(f"/api/defenses/{d.pk}/complete/", {"grade": 15}).status_code == 403
    res = client_for(teachers[1].user).post(f"/api/defenses/{d.pk}/complete/", {"grade": 15}, format="json")
    assert res.status_code == 200
    ready.refresh_from_db()
    assert ready.status == S.DEFENDED


def test_api_check_and_create(ready, rooms, teachers, session, admin_user):
    start, end = slot(session)
    payload = {"internship": ready.pk, "room": rooms[0].pk, "starts_at": start.isoformat(),
               "ends_at": end.isoformat(), "president": teachers[1].pk, "rapporteur": teachers[2].pk}
    c = client_for(admin_user)
    assert c.post("/api/defenses/check/", payload, format="json").json() == {"ok": True, "conflicts": []}
    assert c.post("/api/defenses/", payload, format="json").status_code == 201
    res = c.post("/api/defenses/check/", payload, format="json").json()
    assert res["ok"] is True  # checking the same internship excludes its own defense
    with pytest.raises(ServiceError):
        services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)


def test_xlsx_export(ready, rooms, teachers, session, admin_user):
    start, end = slot(session)
    services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    xlsx = client_for(admin_user).get("/api/defenses/export_xlsx/")
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"


def test_pdf_exports(ready, rooms, teachers, session, admin_user):
    pytest.importorskip("weasyprint")  # needs Pango system libraries (present in the Docker image)
    start, end = slot(session)
    d = services.schedule(ready, rooms[0], start, end, teachers[1], teachers[2], admin_user)
    pdf = client_for(admin_user).get("/api/defenses/export_pdf/")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    conv = client_for(ready.student).get(f"/api/defenses/{d.pk}/convocation/")
    assert conv.status_code == 200 and conv.content.startswith(b"%PDF")
