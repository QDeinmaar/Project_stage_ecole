from django.conf import settings
from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.fields import DateTimeRangeField, BigIntegerRangeField, RangeBoundary, RangeOperators
from django.db import models
from django.db.models import F, Func, Q


class TsTzRange(Func):
    function = "TSTZRANGE"
    output_field = DateTimeRangeField()


class Int8Range(Func):
    function = "INT8RANGE"
    output_field = BigIntegerRangeField()


class Defense(models.Model):
    class Status(models.TextChoices):
        PLANNED = "PLANNED", "Planifiée"
        DONE = "DONE", "Effectuée"
        CANCELLED = "CANCELLED", "Annulée"

    internship = models.OneToOneField("internships.Internship", on_delete=models.CASCADE, related_name="defense")
    room = models.ForeignKey("academics.Room", on_delete=models.PROTECT, related_name="defenses")
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PLANNED, db_index=True)
    grade = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at"]
        constraints = [
            models.CheckConstraint(condition=Q(ends_at__gt=F("starts_at")), name="defense_end_after_start"),
            # A room can never be double-booked, even under concurrent requests.
            # The room id is wrapped in a one-value range ([id, id]) so the constraint only needs
            # PostgreSQL's built-in GiST range support (no btree_gist extension): two such ranges
            # overlap exactly when the room is the same.
            ExclusionConstraint(
                name="defense_room_no_overlap",
                expressions=[
                    (TsTzRange("starts_at", "ends_at", RangeBoundary()), RangeOperators.OVERLAPS),
                    (Int8Range("room", "room", RangeBoundary(inclusive_lower=True, inclusive_upper=True)),
                     RangeOperators.OVERLAPS),
                ],
                condition=~Q(status="CANCELLED"),
            ),
        ]

    def __str__(self):
        return f"{self.internship.student} - {self.starts_at:%d/%m %H:%M}"


class JuryMember(models.Model):
    class Role(models.TextChoices):
        PRESIDENT = "PRESIDENT", "Président"
        RAPPORTEUR = "RAPPORTEUR", "Rapporteur"
        SUPERVISOR = "SUPERVISOR", "Encadrant"

    defense = models.ForeignKey(Defense, on_delete=models.CASCADE, related_name="jury")
    teacher = models.ForeignKey("accounts.TeacherProfile", on_delete=models.PROTECT, related_name="juries")
    role = models.CharField(max_length=10, choices=Role.choices)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["defense", "teacher"], name="jury_teacher_once"),
            models.UniqueConstraint(fields=["defense", "role"], name="jury_role_once"),
        ]
