from django.http import HttpResponse
from django_filters import rest_framework as filters
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.academics.models import AcademicSession
from apps.common.exceptions import ServiceError
from apps.common.permissions import IsAdmin

from . import exports, services
from .models import Defense, JuryMember
from .serializers import (
    CancelSerializer, CheckResultSerializer, CompleteSerializer, DefenseSerializer, SlotSerializer,
)


class DefenseFilter(filters.FilterSet):
    date_from = filters.DateFilter(field_name="starts_at", lookup_expr="date__gte")
    date_to = filters.DateFilter(field_name="starts_at", lookup_expr="date__lte")
    teacher = filters.NumberFilter(field_name="jury__teacher", distinct=True)

    class Meta:
        model = Defense
        fields = ["room", "status", "date_from", "date_to", "teacher"]


class DefenseViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = Defense.objects.none()
    serializer_class = DefenseSerializer
    filterset_class = DefenseFilter
    pagination_class = None

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Defense.objects.none()
        user = self.request.user
        qs = Defense.objects.select_related(
            "room", "internship__student__student_profile", "internship__company", "internship__session"
        ).prefetch_related("jury__teacher__user")
        session = AcademicSession.current()
        if session and "all_sessions" not in self.request.query_params:
            qs = qs.filter(internship__session=session)
        if user.role == "ADMIN":
            return qs
        if user.role == "TEACHER":
            return qs.filter(jury__teacher=user.teacher_profile).exclude(status="CANCELLED").distinct()
        return qs.filter(internship__student=user).exclude(status="CANCELLED")

    def _slot(self, request):
        s = SlotSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return s.validated_data

    @extend_schema(request=SlotSerializer, responses=CheckResultSerializer)
    @action(detail=False, methods=["post"], permission_classes=[IsAdmin])
    def check(self, request):
        """Dry-run: list conflicts for a proposed slot without saving anything."""
        d = self._slot(request)
        jury = services.build_jury(d["internship"], d["president"], d["rapporteur"])
        excl = d.get("defense").pk if d.get("defense") else getattr(getattr(d["internship"], "defense", None), "pk", None)
        conflicts = services.check_conflicts(d["internship"], d["room"], d["starts_at"], d["ends_at"], jury, excl)
        return Response({"ok": not conflicts, "conflicts": [c.__dict__ for c in conflicts]})

    @extend_schema(request=SlotSerializer, responses=DefenseSerializer)
    def create(self, request):
        if request.user.role != "ADMIN":
            raise PermissionDenied()
        d = self._slot(request)
        defense = services.schedule(d["internship"], d["room"], d["starts_at"], d["ends_at"],
                                    d["president"], d["rapporteur"], request.user)
        return Response(DefenseSerializer(defense).data, status=201)

    @extend_schema(request=SlotSerializer, responses=DefenseSerializer)
    def partial_update(self, request, pk=None):
        if request.user.role != "ADMIN":
            raise PermissionDenied()
        defense = self.get_object()
        d = self._slot(request)
        if d["internship"].pk != defense.internship_id:
            raise ServiceError("Le stage d'une soutenance ne peut pas changer.")
        defense = services.reschedule(defense, d["room"], d["starts_at"], d["ends_at"],
                                      d["president"], d["rapporteur"], request.user)
        return Response(DefenseSerializer(defense).data)

    @extend_schema(request=CancelSerializer, responses=DefenseSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def cancel(self, request, pk=None):
        s = CancelSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return Response(DefenseSerializer(services.cancel(self.get_object(), request.user, s.validated_data["reason"])).data)

    @extend_schema(request=CompleteSerializer, responses=DefenseSerializer)
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        defense = self.get_object()
        user = request.user
        is_president = user.role == "TEACHER" and defense.jury.filter(
            teacher=user.teacher_profile, role=JuryMember.Role.PRESIDENT).exists()
        if user.role != "ADMIN" and not is_president:
            raise PermissionDenied("Seul l'administrateur ou le président du jury peut clôturer la soutenance.")
        s = CompleteSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return Response(DefenseSerializer(services.complete(defense, user, **s.validated_data)).data)

    @extend_schema(responses={(200, "application/pdf"): bytes})
    @action(detail=False, methods=["get"])
    def export_pdf(self, request):
        defenses = self.filter_queryset(self.get_queryset()).exclude(status="CANCELLED")
        pdf = exports.schedule_pdf(defenses, AcademicSession.current())
        return HttpResponse(pdf, content_type="application/pdf",
                            headers={"Content-Disposition": 'inline; filename="planning-soutenances.pdf"'})

    @extend_schema(responses={(200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"): bytes})
    @action(detail=False, methods=["get"])
    def export_xlsx(self, request):
        defenses = self.filter_queryset(self.get_queryset()).exclude(status="CANCELLED")
        return HttpResponse(
            exports.schedule_xlsx(defenses),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": 'attachment; filename="planning-soutenances.xlsx"'},
        )

    @extend_schema(responses={(200, "application/pdf"): bytes})
    @action(detail=True, methods=["get"])
    def convocation(self, request, pk=None):
        defense = self.get_object()
        if defense.status == "CANCELLED":
            raise ServiceError("Soutenance annulée.")
        return HttpResponse(exports.convocation_pdf(defense), content_type="application/pdf",
                            headers={"Content-Disposition": f'inline; filename="convocation-{defense.pk}.pdf"'})
