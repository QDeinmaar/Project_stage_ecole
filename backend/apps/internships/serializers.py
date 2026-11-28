from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.models import TeacherProfile

from .models import Company, Document, Internship, StatusHistory


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ["id", "name", "city", "sector", "website"]


class PersonSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    full_name = serializers.CharField()
    email = serializers.EmailField()


class StudentSummarySerializer(PersonSerializer):
    student_number = serializers.CharField(source="student_profile.student_number")
    level = serializers.CharField(source="student_profile.level")
    department = serializers.CharField(source="student_profile.department.code", default=None, allow_null=True)
    phone = serializers.CharField(source="student_profile.phone")


class SupervisorSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    user_id = serializers.IntegerField(source="user.id")
    full_name = serializers.CharField(source="user.full_name")
    email = serializers.EmailField(source="user.email")


class DocumentSerializer(serializers.ModelSerializer):
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", read_only=True, default=None)

    class Meta:
        model = Document
        fields = ["id", "internship", "kind", "kind_label", "file", "original_name", "size", "uploaded_at",
                  "status", "reviewed_by_name", "reviewed_at", "note"]
        read_only_fields = ["original_name", "size", "uploaded_at", "status", "reviewed_at", "note"]
        extra_kwargs = {"file": {"write_only": True}}


class DocumentReviewSerializer(serializers.Serializer):
    accepted = serializers.BooleanField()
    note = serializers.CharField(allow_blank=True, required=False, default="")


class StatusHistorySerializer(serializers.ModelSerializer):
    by_name = serializers.CharField(source="by.full_name", default=None, allow_null=True)

    class Meta:
        model = StatusHistory
        fields = ["id", "from_status", "to_status", "by_name", "at", "note"]


class DefenseSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    room = serializers.CharField(source="room.name")
    status = serializers.CharField()
    grade = serializers.DecimalField(max_digits=4, decimal_places=2, allow_null=True)
    jury = serializers.SerializerMethodField()

    def get_jury(self, obj) -> list[dict]:
        return [{"teacher": j.teacher.user.full_name, "role": j.role, "role_label": j.get_role_display()}
                for j in obj.jury.select_related("teacher__user")]


class InternshipListSerializer(serializers.ModelSerializer):
    student = StudentSummarySerializer(read_only=True)
    company = CompanySerializer(read_only=True, allow_null=True)
    supervisor = SupervisorSummarySerializer(read_only=True, allow_null=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    has_defense = serializers.SerializerMethodField()

    class Meta:
        model = Internship
        fields = ["id", "student", "type", "company", "title", "tags", "start_date", "end_date",
                  "status", "status_label", "supervisor", "has_defense", "updated_at"]
        read_only_fields = fields

    def get_has_defense(self, obj) -> bool:
        d = getattr(obj, "defense", None)
        return bool(d and d.status != "CANCELLED")


class InternshipDetailSerializer(InternshipListSerializer):
    company_id = serializers.PrimaryKeyRelatedField(
        source="company", queryset=Company.objects.all(), write_only=True, allow_null=True, required=False
    )
    documents = DocumentSerializer(many=True, read_only=True)
    history = StatusHistorySerializer(many=True, read_only=True)
    defense = serializers.SerializerMethodField()
    missing = serializers.SerializerMethodField()
    session_label = serializers.CharField(source="session.label", read_only=True)

    class Meta(InternshipListSerializer.Meta):
        fields = InternshipListSerializer.Meta.fields + [
            "company_id", "session", "session_label", "description", "host_name", "host_position",
            "host_email", "host_phone", "rejection_reason", "documents", "history", "defense", "missing",
            "created_at",
        ]
        read_only_fields = ["session", "status", "rejection_reason", "type"]

    @extend_schema_field(DefenseSummarySerializer(allow_null=True))
    def get_defense(self, obj):
        d = getattr(obj, "defense", None)
        if not d or d.status == "CANCELLED":
            return None
        return DefenseSummarySerializer(d).data

    def get_missing(self, obj) -> list[str]:
        from .services import missing_for_submission

        return missing_for_submission(obj) if obj.is_editable_by_student else []

    def validate_tags(self, value):
        return sorted({t.strip().lower() for t in value if t.strip()})[:10]

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end <= start:
            raise serializers.ValidationError({"end_date": "La date de fin doit être après la date de début."})
        return attrs


class RejectSerializer(serializers.Serializer):
    reason = serializers.CharField()


class NoteSerializer(serializers.Serializer):
    note = serializers.CharField(allow_blank=True, required=False, default="")


class AssignSerializer(serializers.Serializer):
    teacher = serializers.PrimaryKeyRelatedField(queryset=TeacherProfile.objects.all())
    force = serializers.BooleanField(default=False)


class SuggestionSerializer(serializers.Serializer):
    teacher_id = serializers.IntegerField(source="teacher.id")
    full_name = serializers.CharField(source="teacher.user.full_name")
    department = serializers.CharField(source="teacher.department.code", default=None, allow_null=True)
    specialties = serializers.ListField(child=serializers.CharField(), source="teacher.specialties")
    max_supervisions = serializers.IntegerField(source="teacher.max_supervisions")
    load = serializers.IntegerField()
    matches = serializers.ListField(child=serializers.CharField())
    score = serializers.FloatField()
