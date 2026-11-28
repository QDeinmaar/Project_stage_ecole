from django.db.models import Count, F, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, parsers, permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.academics.models import AcademicSession
from apps.common.exceptions import ServiceError
from apps.common.permissions import IsAdmin, IsStudent

from . import services
from .models import Company, Document, Internship
from .serializers import (
    AssignSerializer, CompanySerializer, DocumentReviewSerializer, DocumentSerializer, InternshipDetailSerializer,
    InternshipListSerializer, NoteSerializer, RejectSerializer, SuggestionSerializer,
)


def visible_internships(user):
    qs = Internship.objects.select_related(
        "student__student_profile__department", "company", "supervisor__user", "session", "defense__room"
    )
    if user.role == "ADMIN":
        return qs
    if user.role == "TEACHER":
        tp = getattr(user, "teacher_profile", None)
        return qs.filter(Q(supervisor=tp) | Q(defense__jury__teacher=tp)).distinct()
    return qs.filter(student=user)


class CompanyViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin,
                     viewsets.GenericViewSet):
    queryset = Company.objects.all()
    serializer_class = CompanySerializer
    search_fields = ["name", "city", "sector"]
    pagination_class = None

    def get_permissions(self):
        if self.action == "update" or self.action == "partial_update":
            return [IsAdmin()]
        return [permissions.IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        qs = self.filter_queryset(self.get_queryset())[:30]
        return Response(self.get_serializer(qs, many=True).data)

    def perform_create(self, serializer):
        name = serializer.validated_data["name"].strip()
        city = serializer.validated_data.get("city", "").strip()
        existing = Company.objects.filter(name__iexact=name, city=city).first()
        if existing:
            serializer.instance = existing
        else:
            serializer.save(name=name, city=city)


class InternshipViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                        mixins.UpdateModelMixin, viewsets.GenericViewSet):
    filterset_fields = {"status": ["exact", "in"], "session": ["exact"], "supervisor": ["exact", "isnull"],
                        "type": ["exact"], "student__student_profile__department": ["exact"]}
    search_fields = ["title", "student__first_name", "student__last_name", "student__email",
                     "student__student_profile__student_number", "company__name"]
    ordering_fields = ["updated_at", "student__last_name", "status"]
    pagination_class = None
    http_method_names = ["get", "post", "patch"]
    queryset = Internship.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Internship.objects.none()
        return visible_internships(self.request.user)

    def get_serializer_class(self):
        return InternshipListSerializer if self.action == "list" else InternshipDetailSerializer

    def get_object(self):
        obj = get_object_or_404(
            self.get_queryset().prefetch_related("documents", "history__by"), pk=self.kwargs["pk"]
        )
        self.check_object_permissions(self.request, obj)
        return obj

    def _detail(self, internship):
        internship.refresh_from_db()
        return Response(InternshipDetailSerializer(internship, context=self.get_serializer_context()).data)

    @extend_schema(responses=InternshipDetailSerializer)
    @action(detail=False, methods=["get"], permission_classes=[IsStudent])
    def mine(self, request):
        session = AcademicSession.current()
        internship = self.get_queryset().filter(session=session).first()
        if not internship:
            return Response({"detail": "Aucun stage déclaré pour la session en cours."}, status=404)
        return Response(InternshipDetailSerializer(internship, context=self.get_serializer_context()).data)

    def perform_create(self, serializer):
        user = self.request.user
        if user.role != "STUDENT":
            raise PermissionDenied("Seuls les étudiants déclarent un stage.")
        if not user.student_profile.onboarding_completed:
            raise ServiceError("Complétez d'abord votre profil.")
        session = AcademicSession.current()
        if not session:
            raise ServiceError("Aucune session de stages n'est ouverte.")
        if Internship.objects.filter(student=user, session=session).exists():
            raise ServiceError("Vous avez déjà un stage pour cette session.")
        serializer.save(student=user, session=session, type=user.student_profile.level)

    def perform_update(self, serializer):
        internship = serializer.instance
        user = self.request.user
        if user.role == "TEACHER":
            raise PermissionDenied()
        if user.role == "STUDENT" and not internship.is_editable_by_student:
            raise ServiceError("Ce stage ne peut plus être modifié. Contactez l'administration.")
        serializer.save()

    @extend_schema(request=None, responses=InternshipDetailSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsStudent])
    def submit(self, request, pk=None):
        return self._detail(services.submit(self.get_object(), request.user))

    @extend_schema(request=NoteSerializer, responses=InternshipDetailSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def validate(self, request, pk=None):
        s = NoteSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return self._detail(services.validate(self.get_object(), request.user, s.validated_data["note"]))

    @extend_schema(request=RejectSerializer, responses=InternshipDetailSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def reject(self, request, pk=None):
        s = RejectSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return self._detail(services.reject(self.get_object(), request.user, s.validated_data["reason"]))

    @extend_schema(request=AssignSerializer, responses=InternshipDetailSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def assign(self, request, pk=None):
        s = AssignSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        return self._detail(services.assign_supervisor(
            self.get_object(), s.validated_data["teacher"], request.user, s.validated_data["force"]
        ))

    @extend_schema(responses=SuggestionSerializer(many=True))
    @action(detail=True, methods=["get"], permission_classes=[IsAdmin])
    def suggestions(self, request, pk=None):
        return Response(SuggestionSerializer(services.suggest_supervisors(self.get_object()), many=True).data)

    @extend_schema(request=None, responses=InternshipDetailSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsStudent])
    def submit_report(self, request, pk=None):
        return self._detail(services.submit_report(self.get_object(), request.user))


class DocumentViewSet(mixins.CreateModelMixin, mixins.DestroyModelMixin, mixins.ListModelMixin,
                      viewsets.GenericViewSet):
    serializer_class = DocumentSerializer
    parser_classes = [parsers.MultiPartParser, parsers.JSONParser]
    filterset_fields = ["internship", "kind", "status"]
    pagination_class = None
    queryset = Document.objects.none()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Document.objects.none()
        return Document.objects.filter(
            internship__in=visible_internships(self.request.user).values("pk")
        ).select_related("reviewed_by", "internship")

    def perform_create(self, serializer):
        internship = serializer.validated_data["internship"]
        if not visible_internships(self.request.user).filter(pk=internship.pk).exists():
            raise PermissionDenied()
        kind = serializer.validated_data["kind"]
        if not services.can_upload(internship, kind, self.request.user):
            raise ServiceError("Vous ne pouvez pas téléverser ce document à cette étape.")
        f = serializer.validated_data["file"]
        serializer.save(uploaded_by=self.request.user, original_name=f.name[:255], size=f.size)

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role != "ADMIN" and not (
            instance.internship.student_id == user.pk and instance.status != Document.Status.ACCEPTED
            and instance.internship.status not in (Internship.Status.DEFENDED,)
        ):
            raise PermissionDenied("Ce document ne peut plus être supprimé.")
        instance.file.delete(save=False)
        instance.delete()

    @extend_schema(responses={(200, "application/pdf"): bytes})
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        doc = self.get_object()
        return FileResponse(doc.file.open("rb"), as_attachment=False, filename=doc.original_name,
                            content_type="application/pdf")

    @extend_schema(request=DocumentReviewSerializer, responses=DocumentSerializer)
    @action(detail=True, methods=["post"], permission_classes=[IsAdmin])
    def review(self, request, pk=None):
        s = DocumentReviewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        doc = services.review_document(self.get_object(), request.user, **s.validated_data)
        return Response(DocumentSerializer(doc).data)


class DashboardView(APIView):
    @extend_schema(responses=inline_serializer("Dashboard", {"role": serializers.CharField(),
                                                             "data": serializers.DictField()}))
    def get(self, request):
        from apps.defenses.models import Defense

        user = request.user
        session = AcademicSession.current()
        today = timezone.localdate()
        data = {"session": session.label if session else None}
        if session:
            data["deadlines"] = {
                "declaration": session.declaration_deadline, "report": session.report_deadline,
                "defense_start": session.defense_start, "defense_end": session.defense_end,
            }
        internships = Internship.objects.filter(session=session)
        defenses = Defense.objects.filter(internship__session=session).exclude(status="CANCELLED")

        if user.role == "ADMIN":
            counts = dict(internships.values_list("status").annotate(n=Count("id")))
            from apps.accounts.models import TeacherProfile, User

            students = User.objects.filter(role="STUDENT")
            data.update({
                "status_counts": {s: counts.get(s, 0) for s in Internship.Status.values},
                "students_total": students.filter(is_active=True).count(),
                "students_without_internship": students.filter(is_active=True).exclude(
                    internships__session=session).count(),
                "pending_access_requests": students.filter(is_active=False).count(),
                "to_validate": counts.get("SUBMITTED", 0),
                "unassigned": internships.filter(
                    supervisor__isnull=True, status__in=["VALIDATED", "IN_PROGRESS", "REPORT_SUBMITTED"]).count(),
                "unscheduled": internships.filter(status__in=["IN_PROGRESS", "REPORT_SUBMITTED"]).exclude(
                    defense__status__in=["PLANNED", "DONE"]).count(),
                "ready_to_schedule": internships.filter(status="REPORT_SUBMITTED").count(),
                "defenses_planned": defenses.filter(status="PLANNED").count(),
                "defenses_done": defenses.filter(status="DONE").count(),
                "teachers_over_capacity": TeacherProfile.objects.annotate(
                    load=Count("supervised_internships", filter=Q(supervised_internships__session=session))
                ).filter(load__gt=F("max_supervisions")).count(),
            })
        elif user.role == "TEACHER":
            tp = user.teacher_profile
            mine = internships.filter(supervisor=tp)
            data.update({
                "supervised": mine.count(),
                "max_supervisions": tp.max_supervisions,
                "reports_to_read": mine.filter(status="REPORT_SUBMITTED").count(),
                "upcoming_defenses": defenses.filter(jury__teacher=tp, starts_at__date__gte=today).count(),
            })
        else:
            internship = internships.filter(student=user).first()
            data.update({
                "internship_status": internship.status if internship else None,
                "next_steps": student_next_steps(internship, session),
            })
        return Response({"role": user.role, "data": data})



def student_next_steps(internship, session):
    if not session:
        return ["Aucune session de stages ouverte pour le moment."]
    if internship is None:
        return [f"Déclarez votre stage avant le {session.declaration_deadline:%d/%m/%Y}."]
    s = internship.status
    steps = {
        "DRAFT": [f"Complétez et soumettez votre déclaration avant le {session.declaration_deadline:%d/%m/%Y}."],
        "REJECTED": ["Corrigez votre dossier selon le motif de refus, puis soumettez-le à nouveau."],
        "SUBMITTED": ["Votre dossier est en cours de validation par l'administration."],
        "VALIDATED": ["Un encadrant académique va vous être affecté."],
        "IN_PROGRESS": [f"Déposez votre rapport avant le {session.report_deadline:%d/%m/%Y}."],
        "REPORT_SUBMITTED": ["Votre soutenance va être planifiée."],
        "DEFENSE_SCHEDULED": ["Préparez votre présentation. Consultez la date et le jury ci-dessous."],
        "DEFENDED": ["Félicitations, votre stage est terminé."],
    }
    return steps.get(s, [])
