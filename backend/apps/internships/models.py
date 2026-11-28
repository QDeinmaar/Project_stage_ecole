import uuid
from pathlib import Path

from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.db import models
from django.db.models import Q

from apps.common.files import validate_pdf


class Company(models.Model):
    name = models.CharField(max_length=150)
    city = models.CharField(max_length=80, blank=True)
    sector = models.CharField(max_length=80, blank=True)
    website = models.URLField(blank=True)
    extra = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(models.functions.Lower("name"), "city", name="unique_company_name_city")]
        verbose_name_plural = "companies"

    def __str__(self):
        return f"{self.name} ({self.city})" if self.city else self.name


class Internship(models.Model):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Brouillon"
        SUBMITTED = "SUBMITTED", "Soumis"
        REJECTED = "REJECTED", "Refusé"
        VALIDATED = "VALIDATED", "Validé"
        IN_PROGRESS = "IN_PROGRESS", "En cours"
        REPORT_SUBMITTED = "REPORT_SUBMITTED", "Rapport déposé"
        DEFENSE_SCHEDULED = "DEFENSE_SCHEDULED", "Soutenance planifiée"
        DEFENDED = "DEFENDED", "Soutenu"

    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="internships",
                                limit_choices_to={"role": "STUDENT"})
    session = models.ForeignKey("academics.AcademicSession", on_delete=models.PROTECT, related_name="internships")
    type = models.CharField(max_length=3, choices=[("PFA", "PFA"), ("PFE", "PFE")], default="PFE")
    company = models.ForeignKey(Company, null=True, blank=True, on_delete=models.PROTECT, related_name="internships")
    host_name = models.CharField("Encadrant entreprise", max_length=120, blank=True)
    host_position = models.CharField(max_length=120, blank=True)
    host_email = models.EmailField(blank=True)
    host_phone = models.CharField(max_length=30, blank=True)
    title = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    tags = ArrayField(models.CharField(max_length=40), default=list, blank=True,
                      help_text="Technologies / domaines, utilisés pour suggérer un encadrant")
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT, db_index=True)
    supervisor = models.ForeignKey("accounts.TeacherProfile", null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name="supervised_internships")
    rejection_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(fields=["student", "session"], name="one_internship_per_student_session"),
            models.CheckConstraint(
                condition=Q(end_date__isnull=True) | Q(start_date__isnull=True) | Q(end_date__gt=models.F("start_date")),
                name="internship_dates_order",
            ),
        ]

    def __str__(self):
        return f"{self.student} - {self.title or 'sans titre'}"

    @property
    def is_editable_by_student(self):
        return self.status in (self.Status.DRAFT, self.Status.REJECTED)


def document_path(instance, filename):
    return f"documents/{instance.internship.session_id}/{instance.internship_id}/{uuid.uuid4().hex}{Path(filename).suffix.lower()}"


class Document(models.Model):
    class Kind(models.TextChoices):
        CONVENTION = "CONVENTION", "Convention de stage"
        ATTESTATION = "ATTESTATION", "Attestation de stage"
        REPORT = "REPORT", "Rapport"
        OTHER = "OTHER", "Autre"

    class Status(models.TextChoices):
        PENDING = "PENDING", "En attente"
        ACCEPTED = "ACCEPTED", "Accepté"
        REFUSED = "REFUSED", "Refusé"

    internship = models.ForeignKey(Internship, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=12, choices=Kind.choices)
    file = models.FileField(upload_to=document_path, validators=[validate_pdf])
    original_name = models.CharField(max_length=255)
    size = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                    related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self):
        return f"{self.get_kind_display()} - {self.internship_id}"


class StatusHistory(models.Model):
    internship = models.ForeignKey(Internship, on_delete=models.CASCADE, related_name="history")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    at = models.DateTimeField(auto_now_add=True)
    note = models.TextField(blank=True)

    class Meta:
        ordering = ["at"]
        verbose_name_plural = "status history"
