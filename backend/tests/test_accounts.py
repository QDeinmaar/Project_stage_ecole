import io

from django.core import mail

from apps.accounts import services
from apps.accounts.emails import token_link
from apps.accounts.models import User

from .conftest import client_for


def test_csv_import_creates_students_and_reports_errors(admin_user, dept, django_capture_on_commit_callbacks):
    csv = ("student_number;first_name;last_name;email;level;department\n"
           "E1;Ali;A;ali@t.local;PFE;GI\n"
           "E2;Bo;B;bo@t.local;PFA;\n"
           "E3;Ce;C;ce@t.local;PFE;XX\n"
           "E1;Du;D;du@t.local;PFE;GI\n")
    f = io.BytesIO(csv.encode())
    f.name = "s.csv"
    with django_capture_on_commit_callbacks(execute=True):
        res = client_for(admin_user).post("/api/students/import_csv/", {"file": f}, format="multipart")
    body = res.json()
    assert res.status_code == 200, body
    assert body["created"] == 2 and body["skipped"] == 1 and len(body["errors"]) == 2
    assert len(mail.outbox) == 2
    assert not User.objects.get(email="ali@t.local").has_usable_password()


def test_invite_activation_then_login(db, dept):
    user = services.create_student(email="new@t.local", first_name="N", last_name="E", student_number="X1",
                                   send_invitation=False)
    uid, token = token_link(user, "activate").rsplit("/", 2)[-2:]
    c = client_for(user)
    c.force_authenticate(None)
    assert c.post("/api/auth/login/", {"email": "new@t.local", "password": "Str0ng!pass"}).status_code == 401
    res = c.post("/api/auth/set-password/", {"uid": uid, "token": token, "password": "Str0ng!pass"})
    assert res.status_code == 200
    # The token is single-use: the password hash changed.
    assert c.post("/api/auth/set-password/", {"uid": uid, "token": token, "password": "Other!pass1"}).status_code == 400
    res = c.post("/api/auth/login/", {"email": "new@t.local", "password": "Str0ng!pass"})
    assert res.status_code == 200 and res.json()["user"]["role"] == "STUDENT"
    assert "refresh_token" in res.cookies
    assert c.post("/api/auth/refresh/").status_code == 200


def test_access_request_is_pending_until_approved(admin_user, django_capture_on_commit_callbacks):
    c = client_for(admin_user)
    c.force_authenticate(None)
    c.post("/api/auth/request-access/", {"email": "p@t.local", "first_name": "P", "last_name": "Q",
                                         "student_number": "P1"})
    u = User.objects.get(email="p@t.local")
    assert not u.is_active
    with django_capture_on_commit_callbacks(execute=True):
        res = client_for(admin_user).post(f"/api/students/{u.pk}/approve/")
    assert res.status_code == 200 and len(mail.outbox) == 1


def test_onboarding(db, dept):
    u = services.create_student(email="o@t.local", first_name="O", last_name="E", student_number="O1",
                                send_invitation=False)
    res = client_for(u).post("/api/me/onboarding/", {"first_name": "Omar", "last_name": "E", "phone": "+212 600000000",
                                                     "level": "PFE", "department": dept.pk})
    assert res.status_code == 200 and res.json()["student_profile"]["onboarding_completed"] is True


def test_role_guards(db, admin_user, student, teachers):
    assert client_for(student).get("/api/students/").status_code == 403
    assert client_for(teachers[0].user).post("/api/rooms/", {"name": "Z"}).status_code == 403
    assert client_for(admin_user).post("/api/rooms/", {"name": "Z"}).status_code == 201
