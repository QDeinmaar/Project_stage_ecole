from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.academics.models import Department
from apps.academics.serializers import DepartmentSerializer

from .models import StudentProfile, TeacherProfile, User


class StudentProfileSerializer(serializers.ModelSerializer):
    department = DepartmentSerializer(read_only=True, allow_null=True)

    class Meta:
        model = StudentProfile
        fields = ["student_number", "level", "department", "program", "phone", "onboarding_completed"]


class TeacherProfileSerializer(serializers.ModelSerializer):
    department = DepartmentSerializer(read_only=True, allow_null=True)

    class Meta:
        model = TeacherProfile
        fields = ["id", "department", "max_supervisions", "specialties"]


class MeSerializer(serializers.ModelSerializer):
    student_profile = StudentProfileSerializer(read_only=True)
    teacher_profile = TeacherProfileSerializer(read_only=True)
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "full_name", "role",
                  "student_profile", "teacher_profile"]
        read_only_fields = ["email", "role"]


class OnboardingSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.RegexField(r"^\+?[0-9 .-]{8,20}$", error_messages={"invalid": "Numéro invalide."})
    level = serializers.ChoiceField(choices=StudentProfile.Level.choices)
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all())
    program = serializers.CharField(max_length=120, allow_blank=True, required=False)


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class TokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    user = MeSerializer()


class SetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate_password(self, value):
        validate_password(value)
        return value


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()


class AccessRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    student_number = serializers.CharField(max_length=30)


class StudentSerializer(serializers.ModelSerializer):
    """Admin view of a student account (user + profile flattened)."""

    student_number = serializers.CharField(source="student_profile.student_number")
    level = serializers.ChoiceField(source="student_profile.level", choices=StudentProfile.Level.choices)
    department = serializers.PrimaryKeyRelatedField(
        source="student_profile.department", queryset=Department.objects.all(), allow_null=True, required=False
    )
    department_code = serializers.CharField(source="student_profile.department.code", read_only=True, default=None, allow_null=True)
    program = serializers.CharField(source="student_profile.program", allow_blank=True, required=False)
    phone = serializers.CharField(source="student_profile.phone", read_only=True)
    onboarding_completed = serializers.BooleanField(source="student_profile.onboarding_completed", read_only=True)
    has_password = serializers.SerializerMethodField()
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "first_name", "last_name", "full_name", "is_active", "invited_at",
                  "has_password", "student_number", "level", "department", "department_code",
                  "program", "phone", "onboarding_completed"]
        read_only_fields = ["is_active", "invited_at"]

    def get_has_password(self, obj) -> bool:
        return obj.has_usable_password()

    def update(self, instance, validated_data):
        profile_data = validated_data.pop("student_profile", {})
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        for k, v in profile_data.items():
            setattr(instance.student_profile, k, v)
        instance.student_profile.save()
        return instance


class StudentCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    student_number = serializers.CharField(max_length=30)
    level = serializers.ChoiceField(choices=StudentProfile.Level.choices, default="PFE")
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), allow_null=True, required=False)
    program = serializers.CharField(allow_blank=True, required=False, default="")


class ImportReportSerializer(serializers.Serializer):
    created = serializers.IntegerField()
    skipped = serializers.IntegerField()
    errors = serializers.ListField(child=serializers.DictField())


class TeacherSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email")
    first_name = serializers.CharField(source="user.first_name")
    last_name = serializers.CharField(source="user.last_name")
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), allow_null=True, required=False)
    department_code = serializers.CharField(source="department.code", read_only=True, default=None, allow_null=True)
    current_load = serializers.IntegerField(read_only=True, default=0)
    has_password = serializers.SerializerMethodField()

    class Meta:
        model = TeacherProfile
        fields = ["id", "user_id", "email", "first_name", "last_name", "full_name", "department",
                  "department_code", "max_supervisions", "specialties", "current_load", "has_password"]

    def get_has_password(self, obj) -> bool:
        return obj.user.has_usable_password()

    def validate_email(self, value):
        value = value.lower()
        qs = User.objects.filter(email=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.user_id)
        if qs.exists():
            raise serializers.ValidationError("Cet email est déjà utilisé.")
        return value

    def create(self, validated_data):
        user_data = validated_data.pop("user")
        user = User.objects.create_user(role=User.Role.TEACHER, **user_data)
        return TeacherProfile.objects.create(user=user, **validated_data)

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        for k, v in user_data.items():
            setattr(instance.user, k, v)
        instance.user.save()
        return super().update(instance, validated_data)
