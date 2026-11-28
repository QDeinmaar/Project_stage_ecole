from django.db import models
from django.db.models import Q


class Department(models.Model):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return self.code


class AcademicSession(models.Model):
    label = models.CharField(max_length=80, unique=True)
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=False)
    declaration_deadline = models.DateField(help_text="Date limite de déclaration du stage")
    report_deadline = models.DateField(help_text="Date limite de dépôt du rapport")
    defense_start = models.DateField()
    defense_end = models.DateField()

    class Meta:
        ordering = ["-start_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["is_current"], condition=Q(is_current=True), name="single_current_session"
            ),
            models.CheckConstraint(
                condition=Q(defense_end__gte=models.F("defense_start")), name="defense_window_order"
            ),
        ]

    def __str__(self):
        return self.label

    @classmethod
    def current(cls):
        return cls.objects.filter(is_current=True).first()

    def save(self, *args, **kwargs):
        if self.is_current:
            AcademicSession.objects.exclude(pk=self.pk).filter(is_current=True).update(
                is_current=False
            )
        super().save(*args, **kwargs)


class Room(models.Model):
    name = models.CharField(max_length=60, unique=True)
    building = models.CharField(max_length=60, blank=True)
    capacity = models.PositiveIntegerField(default=20)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name
