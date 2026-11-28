from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.contrib.postgres.fields import ArrayField
from django.db import models


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("Email requis")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("role", User.Role.ADMIN)
        return self.create_user(email, password, **extra)


class User(AbstractUser):
    class Role(models.TextChoices):
        STUDENT = "STUDENT", "Étudiant"
        TEACHER = "TEACHER", "Enseignant"
        ADMIN = "ADMIN", "Administrateur"

    username = None
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    invited_at = models.DateTimeField(null=True, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []
    objects = UserManager()

    class Meta:
        ordering = ["last_name", "first_name"]

    def __str__(self):
        return self.get_full_name() or self.email

    @property
    def full_name(self):
        return self.get_full_name() or self.email


class StudentProfile(models.Model):
    class Level(models.TextChoices):
        PFA = "PFA", "PFA (projet de fin d'année)"
        PFE = "PFE", "PFE (projet de fin d'études)"

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_profile")
    student_number = models.CharField(max_length=30, unique=True)
    level = models.CharField(max_length=3, choices=Level.choices, default=Level.PFE)
    department = models.ForeignKey(
        "academics.Department", null=True, blank=True, on_delete=models.SET_NULL, related_name="students"
    )
    program = models.CharField(max_length=120, blank=True, help_text="Filière")
    phone = models.CharField(max_length=30, blank=True)
    onboarding_completed = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.student_number} - {self.user}"


class TeacherProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="teacher_profile")
    department = models.ForeignKey(
        "academics.Department", null=True, blank=True, on_delete=models.SET_NULL, related_name="teachers"
    )
    max_supervisions = models.PositiveIntegerField(default=8)
    specialties = ArrayField(models.CharField(max_length=40), default=list, blank=True)

    class Meta:
        ordering = ["user__last_name"]

    def __str__(self):
        return str(self.user)
