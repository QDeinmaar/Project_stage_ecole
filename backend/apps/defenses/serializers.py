from rest_framework import serializers

from apps.academics.models import Room
from apps.accounts.models import TeacherProfile
from apps.internships.models import Internship

from .models import Defense, JuryMember


class JuryMemberSerializer(serializers.ModelSerializer):
    teacher_id = serializers.IntegerField(source="teacher.id")
    full_name = serializers.CharField(source="teacher.user.full_name")
    role_label = serializers.CharField(source="get_role_display")

    class Meta:
        model = JuryMember
        fields = ["teacher_id", "full_name", "role", "role_label"]


class DefenseSerializer(serializers.ModelSerializer):
    internship_id = serializers.IntegerField(source="internship.id", read_only=True)
    student_name = serializers.CharField(source="internship.student.full_name", read_only=True)
    student_id = serializers.IntegerField(source="internship.student.id", read_only=True)
    title = serializers.CharField(source="internship.title", read_only=True)
    company = serializers.CharField(source="internship.company.name", read_only=True, default=None, allow_null=True)
    type = serializers.CharField(source="internship.type", read_only=True)
    room_id = serializers.IntegerField(source="room.id", read_only=True)
    room_name = serializers.CharField(source="room.name", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    jury = JuryMemberSerializer(many=True, read_only=True)

    class Meta:
        model = Defense
        fields = ["id", "internship_id", "student_id", "student_name", "title", "company", "type",
                  "room_id", "room_name", "starts_at", "ends_at", "status", "status_label", "grade", "notes", "jury"]


class SlotSerializer(serializers.Serializer):
    internship = serializers.PrimaryKeyRelatedField(queryset=Internship.objects.select_related("session", "supervisor__user"))
    room = serializers.PrimaryKeyRelatedField(queryset=Room.objects.all())
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    president = serializers.PrimaryKeyRelatedField(queryset=TeacherProfile.objects.select_related("user"))
    rapporteur = serializers.PrimaryKeyRelatedField(queryset=TeacherProfile.objects.select_related("user"))
    defense = serializers.PrimaryKeyRelatedField(queryset=Defense.objects.all(), required=False, allow_null=True,
                                                 help_text="Soutenance à exclure (modification)")


class ConflictSerializer(serializers.Serializer):
    code = serializers.CharField()
    message = serializers.CharField()


class CheckResultSerializer(serializers.Serializer):
    ok = serializers.BooleanField()
    conflicts = ConflictSerializer(many=True)


class CancelSerializer(serializers.Serializer):
    reason = serializers.CharField(allow_blank=True, required=False, default="")


class CompleteSerializer(serializers.Serializer):
    grade = serializers.DecimalField(max_digits=4, decimal_places=2, required=False, allow_null=True)
    notes = serializers.CharField(allow_blank=True, required=False, default="")
