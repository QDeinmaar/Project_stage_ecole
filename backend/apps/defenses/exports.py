import io
from itertools import groupby

from django.template.loader import render_to_string
from django.utils import timezone
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter


def _jury(defense, role):
    m = next((j for j in defense.jury.all() if j.role == role), None)
    return m.teacher.user.full_name if m else ""


def _rows(defenses):
    for d in defenses:
        start, end = timezone.localtime(d.starts_at), timezone.localtime(d.ends_at)
        yield {
            "date": start.date(), "start": start.strftime("%H:%M"), "end": end.strftime("%H:%M"),
            "room": d.room.name, "student": d.internship.student.full_name,
            "number": d.internship.student.student_profile.student_number,
            "type": d.internship.type, "title": d.internship.title,
            "company": d.internship.company.name if d.internship.company else "",
            "president": _jury(d, "PRESIDENT"), "rapporteur": _jury(d, "RAPPORTEUR"),
            "supervisor": _jury(d, "SUPERVISOR"), "status": d.get_status_display(),
        }


def schedule_pdf(defenses, session):
    from weasyprint import HTML

    rows = list(_rows(defenses))
    days = [(day, list(items)) for day, items in groupby(rows, key=lambda r: r["date"])]
    html = render_to_string("defenses/schedule.html", {"days": days, "session": session, "now": timezone.localtime()})
    return HTML(string=html).write_pdf()


def convocation_pdf(defense):
    from weasyprint import HTML

    row = next(_rows([defense]))
    html = render_to_string("defenses/convocation.html", {"d": defense, "r": row, "now": timezone.localtime()})
    return HTML(string=html).write_pdf()


def schedule_xlsx(defenses):
    wb = Workbook()
    ws = wb.active
    ws.title = "Soutenances"
    headers = ["Date", "Début", "Fin", "Salle", "Matricule", "Étudiant", "Type", "Sujet", "Entreprise",
               "Président", "Rapporteur", "Encadrant", "Statut"]
    keys = ["date", "start", "end", "room", "number", "student", "type", "title", "company",
            "president", "rapporteur", "supervisor", "status"]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1F4E79")
    for r in _rows(defenses):
        ws.append([r[k] for k in keys])
    for i, width in enumerate([12, 8, 8, 12, 12, 24, 6, 40, 22, 22, 22, 22, 12], start=1):
        ws.column_dimensions[get_column_letter(i)].width = width
    for cell in ws["A"][1:]:
        cell.number_format = "DD/MM/YYYY"
    ws.freeze_panes = "A2"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
