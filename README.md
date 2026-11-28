# Gestion des stages (PFA / PFE)

A web app that manages end-of-studies internships from start to finish:

- **Students** declare their internship, upload documents (agreement, certificate, report) and follow their progress.
- **The coordinator** validates declarations, assigns an academic supervisor and plans defenses (soutenances) with rooms and juries.
- **Teachers** follow the students they supervise and see the defenses where they sit on the jury.

The interface is in French. Everything runs on your own machine: no paid service and no external account is needed.

**Stack:** React + TypeScript (Vite, Mantine) · Django 5 + Django REST Framework · PostgreSQL 16 · Docker Compose.

---

## Table of contents

1. [Quick start with Docker (recommended)](#1-quick-start-with-docker-recommended)
2. [Demo accounts](#2-demo-accounts)
3. [Guided demo (10 minutes)](#3-guided-demo-10-minutes)
4. [Everyday commands](#4-everyday-commands)
5. [Troubleshooting](#5-troubleshooting)
6. [Running without Docker (for development)](#6-running-without-docker-for-development)
7. [Configuration](#7-configuration)
8. [How the project is organised](#8-how-the-project-is-organised)

---

## 1. Quick start with Docker (recommended)

### What you need

| Tool | Version | Download |
|---|---|---|
| Git | any recent | https://git-scm.com/downloads |
| Docker Desktop (Windows / macOS) or Docker Engine + Compose plugin (Linux) | Compose v2 | https://docs.docker.com/get-docker/ |

Make sure Docker is **running** before you continue: `docker version` must print both a *Client* and a *Server* section.

Free ports needed on your machine: **5173** (app), **8000** (API), **8025** (mailbox), **1025** (SMTP), **5432** (database).

### Install and start

```bash
git clone <this-repository-url> internship-manager
cd internship-manager
docker compose up -d --build
```

The first build downloads images and packages. It takes **5 to 15 minutes** depending on your connection. Later starts take a few seconds.

Then load the demo data:

```bash
docker compose exec backend python manage.py seed_demo
```

### Open the app

| URL | What it is |
|---|---|
| http://localhost:5173 | **The application** |
| http://localhost:8025 | Mailpit: a local mailbox that catches every email the app sends (invitations, notifications) |
| http://localhost:8000/api/docs/ | Interactive API documentation |
| http://localhost:8000/admin/ | Django admin, to browse raw data (log in with the admin demo account) |

> The very first page load can take **20 to 30 seconds** while the development server prepares its files. If the page stays blank, wait a moment and refresh.

---

## 2. Demo accounts

Every demo account uses the password **`Demo2026!`**.

| Email | Role | What you will see |
|---|---|---|
| `admin@demo.local` | Coordinator | 3 declarations to validate, internships without supervisor, a planned defense week |
| `teacher1@demo.local` | Teacher | Supervises 2 students and sits on juries |
| `student1@demo.local` | Student | A complete draft, ready to submit |
| `student2@demo.local` | Student | Internship in progress, can upload the final report |
| `student3@demo.local` | Student | Defense scheduled, convocation PDF available |
| `student4@demo.local` | Student | First login: profile onboarding |

More accounts exist with the same password: `teacher2@demo.local` to `teacher6@demo.local` and `student5@demo.local` to `student25@demo.local`.
These addresses are fake: emails sent to them never leave your machine and appear in Mailpit.

---

## 3. Guided demo (10 minutes)

1. **Import students.** Log in as `admin@demo.local` → *Étudiants* → *Importer CSV* → choose `backend/sample_data/students_import.csv`.
   Four students are created; the line with an unknown department is reported as an error.
2. **Activate an account.** Open Mailpit (http://localhost:8025), open Imane's invitation, follow the link and choose a password.
   Log in as Imane: complete the profile, then *Déclarer mon stage*.
3. **Submit a declaration.** Log in as `student1@demo.local` → *Mon stage* → *Soumettre à l'administration*.
4. **Validate and assign.** As admin: dashboard → *À valider* → open the internship → *Valider*.
   In *Encadrant académique*, teachers are ranked by matching specialties and current workload → *Affecter*.
   The student and the teacher are notified (bell icon + Mailpit).
5. **Plan a defense.** As admin → *Soutenances*: click a student in *À planifier*, or select a time slot in the calendar.
   Choose the jury, room and time. Conflicts (room taken, teacher already on another jury, outside the defense period,
   no supervisor) appear immediately and block saving. Drag an existing defense to move it.
   Export the schedule with the *PDF* and *Excel* buttons.
6. **Close a defense.** Log in as the jury president (shown in the defense details) → *Mes soutenances* → open the defense → enter the grade.
7. **Student view.** Log in as `student3@demo.local`: the dashboard shows the defense, the jury and the convocation PDF.

---

## 4. Everyday commands

Run these from the project folder.

| Task | Command |
|---|---|
| Start everything | `docker compose up -d` |
| Stop everything (data is kept) | `docker compose down` |
| See logs | `docker compose logs -f backend` (or `frontend`, `db`) |
| Reset the demo data | `docker compose exec backend python manage.py seed_demo --reset` |
| Delete everything, including the database | `docker compose down -v` |
| Send deadline reminders | `docker compose exec backend python manage.py send_reminders` |
| Back up the database and uploaded files | `docker compose exec backend python manage.py backup_db` |
| Create your own admin account | `docker compose exec backend python manage.py createsuperuser` |
| Run the backend tests | `docker compose exec backend pytest` |
| Rebuild after changing dependencies | `docker compose up -d --build` |

---

## 5. Troubleshooting

**The page at http://localhost:5173 stays blank.**
The development server is still preparing files on the first load. Wait 30 seconds and refresh.
Check progress with `docker compose logs -f frontend`: it is ready when it prints `VITE ... ready`.

**"Serveur injoignable" (server unreachable) on the login page.**
The backend is not running. Run `docker compose ps`; if `backend` is not `Up`, read `docker compose logs backend`.

**`docker compose` says a port is already in use.**
Another program uses one of the ports. Stop it, or change the left-hand number of the port in `docker-compose.yml`
(for example `"5433:5432"` for the database). If you change the app or API port, update `FRONTEND_URL`,
`CORS_ALLOWED_ORIGINS` (backend) and `VITE_API_URL` (frontend) to match.

**`failed to connect to the docker API` / `Cannot connect to the Docker daemon`.**
Docker is not running. Start Docker Desktop and wait until it says *Engine running*.

**Docker Desktop crashes at startup on Windows with an error about `dockerInference`.**
This is a Docker Desktop bug with its built-in AI features. Quit Docker Desktop, open
`%APPDATA%\Docker\settings-store.json`, set `"EnableDockerAI": false`, add `"EnableInference": false`, then start Docker
again. Updating Docker Desktop also helps.

**The build fails with `unexpected EOF` or `short read`.**
A download was interrupted. Run `docker compose up -d --build` again; finished downloads are reused.

**I want to start over.**
`docker compose down -v`, then follow the quick start again.

---

## 6. Running without Docker (for development)

You need **Python 3.12**, **Node.js 22** and **PostgreSQL 16** installed locally.

```bash
# Database
createdb internships            # or create it with pgAdmin

# Backend (in one terminal)
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then edit .env (see below)
python manage.py migrate
python manage.py seed_demo
python manage.py runserver

# Frontend (in another terminal)
cd frontend
npm install
npm run dev
```

In `backend/.env`, set at least:

```ini
DATABASE_URL=postgres://<user>:<password>@localhost:5432/internships
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
```

The console email backend prints emails in the backend terminal, so you do not need a mail server.

PDF export (schedule, convocations) uses WeasyPrint, which needs the Pango libraries.
They are included in the Docker image; outside Docker, follow https://doc.courtbouillon.org/weasyprint/stable/first_steps.html.
Everything else works without them.

---

## 7. Configuration

The backend reads environment variables (in Docker: `backend/.env.example`, loaded by `docker-compose.yml`).

| Variable | Default | Purpose |
|---|---|---|
| `DEBUG` | `1` in Docker | Development mode. Set to `0` on a real server. |
| `SECRET_KEY` | development value | **Change it** before any real deployment (a long random string). |
| `DATABASE_URL` | local PostgreSQL | Database connection. |
| `FRONTEND_URL` | `http://localhost:5173` | Used to build links in emails. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Where the frontend is served from. |
| `EMAIL_HOST`, `EMAIL_PORT` | Mailpit in Docker | Any SMTP server you control, for example your school's relay. |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | empty | SMTP login, if your server needs one. |
| `EMAIL_BACKEND` | SMTP | Set to the console backend to print emails instead of sending them. |
| `DEFAULT_FROM_EMAIL` | `Stages <no-reply@stages.local>` | Sender of every email. |

The frontend reads `VITE_API_URL` (default `http://localhost:8000`).

Email is best effort: if the mail server is down, actions still succeed and users still get the in-app notification.

---

## 8. How the project is organised

```
backend/
  config/             Django settings and URLs
  apps/accounts       users (email login, roles), student/teacher profiles, invitations, CSV import, login tokens
  apps/academics      sessions (deadlines, defense period), departments, rooms
  apps/internships    companies, internships, documents, status history, dashboard
  apps/defenses       defenses, juries, conflict checks, PDF/Excel exports
  apps/notifications  in-app notifications and email
  apps/common         permissions, file checks, commands (seed_demo, send_reminders, backup_db)
  tests/              backend tests (pytest)
  sample_data/        example CSV for the student import
frontend/src/
  api/                API client, generated types, data hooks
  auth/               login session and role guards
  components/         shared UI (documents, calendar, badges...)
  pages/              public, student, teacher and admin screens
docker-compose.yml    database, backend, frontend and Mailpit
```

### Main rules

- **Internship lifecycle:** Draft → Submitted → Validated or Rejected → In progress → Report submitted → Defense scheduled → Defended.
  Every change is recorded in the internship's history.
- **No double booking:** the database itself refuses two defenses in the same room at overlapping times.
  Teacher availability is checked before saving.
- **Accounts:** the coordinator imports students and they receive an invitation email. Students missing from the list
  can request access from the login page; the coordinator approves them.
- **Login:** a short-lived access token kept in memory, and a refresh token in a secure cookie.

### After changing the API

Regenerate the TypeScript types used by the frontend (the backend must be running):

```bash
cd frontend
npm run gen:api
npm run typecheck
```

### Not included yet

Teacher availability and automatic scheduling, grading grids and the defense report (PV), a portal for company
supervisors, and single sign-on with a school account.
