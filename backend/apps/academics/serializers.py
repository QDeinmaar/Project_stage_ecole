from rest_framework import serializers

from .models import AcademicSession, Department, Room


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "code", "name"]


class AcademicSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicSession
        fields = [
            "id", "label", "start_date", "end_date", "is_current",
            "declaration_deadline", "report_deadline", "defense_start", "defense_end",
        ]

    def validate(self, attrs):
        get = lambda k: attrs.get(k, getattr(self.instance, k, None))  # noqa: E731
        if get("end_date") and get("start_date") and get("end_date") < get("start_date"):
            raise serializers.ValidationError({"end_date": "Doit être après la date de début."})
        if get("defense_end") and get("defense_start") and get("defense_end") < get("defense_start"):
            raise serializers.ValidationError({"defense_end": "Doit être après le début des soutenances."})
        return attrs


class RoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Room
        fields = ["id", "name", "building", "capacity", "is_active"]
