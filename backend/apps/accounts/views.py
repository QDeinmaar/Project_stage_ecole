from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, mixins, parsers, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.academics.models import AcademicSession
from apps.common.exceptions import ServiceError
from apps.common.permissions import IsAdmin, IsStudent

from . import services
from .emails import send_password_reset
from .models import StudentProfile, TeacherProfile, User
from .serializers import (
    AccessRequestSerializer, EmailSerializer, ImportReportSerializer, LoginSerializer, MeSerializer,
    OnboardingSerializer, SetPasswordSerializer, StudentCreateSerializer, StudentSerializer,
    TeacherSerializer, TokenResponseSerializer,
)

DetailSerializer = inline_serializer("Detail", {"detail": serializers.CharField()})


def _set_refresh_cookie(response, refresh):
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME, str(refresh),
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True, secure=settings.REFRESH_COOKIE_SECURE, samesite="Lax", path="/api/auth/",
    )


class AuthThrottleMixin:
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class LoginView(AuthThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=LoginSerializer, responses=TokenResponseSerializer)
    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = authenticate(request, email=s.validated_data["email"].lower(), password=s.validated_data["password"])
        if not user:
            return Response({"detail": "Email ou mot de passe incorrect."}, status=status.HTTP_401_UNAUTHORIZED)
        refresh = RefreshToken.for_user(user)
        response = Response({"access": str(refresh.access_token), "user": MeSerializer(user).data})
        _set_refresh_cookie(response, refresh)
        return response


class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=None, responses=TokenResponseSerializer)
    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw:
            return Response({"detail": "Non authentifié."}, status=status.HTTP_401_UNAUTHORIZED)
        try:
            old = RefreshToken(raw)
            user = User.objects.get(pk=old["user_id"], is_active=True)
        except (TokenError, User.DoesNotExist):
            return Response({"detail": "Session expirée."}, status=status.HTTP_401_UNAUTHORIZED)
        refresh = RefreshToken.for_user(user)
        response = Response({"access": str(refresh.access_token), "user": MeSerializer(user).data})
        _set_refresh_cookie(response, refresh)
        return response


class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, path="/api/auth/")
        return response


class SetPasswordView(AuthThrottleMixin, APIView):
    """Used both for invite activation and password reset."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=SetPasswordSerializer, responses=DetailSerializer)
    def post(self, request):
        s = SetPasswordSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.set_password_from_token(s.validated_data["uid"], s.validated_data["token"], s.validated_data["password"])
        return Response({"detail": "Mot de passe enregistré. Vous pouvez vous connecter."})


class PasswordResetRequestView(AuthThrottleMixin, APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=EmailSerializer, responses=DetailSerializer)
    def post(self, request):
        s = EmailSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email=s.validated_data["email"].lower(), is_active=True).first()
        if user:
            send_password_reset(user)
        # Same answer whether or not the account exists.
        return Response({"detail": "Si un compte existe, un email a été envoyé."})


class AccessRequestView(AuthThrottleMixin, APIView):
    """Fallback for students missing from the imported list: creates a pending account."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(request=AccessRequestSerializer, responses=DetailSerializer)
    def post(self, request):
        s = AccessRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        try:
            services.create_student(**d, send_invitation=False, is_active=False)
        except ServiceError:
            pass  # don't reveal whether the email/number already exists
        return Response({"detail": "Demande envoyée. Vous recevrez un email après validation par l'administration."})


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = MeSerializer
    http_method_names = ["get", "patch"]

    def get_object(self):
        return self.request.user


class OnboardingView(APIView):
    permission_classes = [IsStudent]

    @extend_schema(request=OnboardingSerializer, responses=MeSerializer)
    def post(self, request):
        s = OnboardingSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        user = request.user
        with transaction.atomic():
            user.first_name, user.last_name = d["first_name"], d["last_name"]
            user.save(update_fields=["first_name", "last_name"])
            p = user.student_profile
            p.phone, p.level, p.department = d["phone"], d["level"], d["department"]
            p.program = d.get("program", p.program)
            p.onboarding_completed = True
            p.save()
        return Response(MeSerializer(user).data)


class StudentViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                     mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdmin]
    serializer_class = StudentSerializer
    search_fields = ["email", "first_name", "last_name", "student_profile__student_number"]
    filterset_fields = {"is_active": ["exact"], "student_profile__level": ["exact"],
                        "student_profile__department": ["exact"]}
    ordering_fields = ["last_name", "student_profile__student_number", "invited_at"]
    pagination_class = None

    def get_queryset(self):
        return User.objects.filter(role=User.Role.STUDENT).select_related(
            "student_profile", "student_profile__department"
        )

    @extend_schema(request=StudentCreateSerializer, responses=StudentSerializer)
    def create(self, request):
        s = StudentCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = services.create_student(**s.validated_data)
        return Response(StudentSerializer(user).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        request={"multipart/form-data": inline_serializer("CsvUpload", {"file": serializers.FileField()})},
        responses=ImportReportSerializer,
    )
    @action(detail=False, methods=["post"], parser_classes=[parsers.MultiPartParser])
    def import_csv(self, request):
        f = request.FILES.get("file")
        if not f:
            raise ServiceError("Aucun fichier reçu.")
        return Response(services.import_students_csv(f))

    @extend_schema(request=None, responses=DetailSerializer)
    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        user = self.get_object()
        if not user.is_active:
            raise ServiceError("Approuvez d'abord ce compte.")
        sent = services.invite(user)
        return Response({"detail": "Invitation envoyée." if sent else "Échec d'envoi de l'email (voir SMTP)."})

    @extend_schema(request=None, responses=StudentSerializer)
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        user = services.approve_access_request(self.get_object())
        return Response(StudentSerializer(user).data)


class TeacherViewSet(viewsets.ModelViewSet):
    queryset = TeacherProfile.objects.none()
    serializer_class = TeacherSerializer
    pagination_class = None
    search_fields = ["user__email", "user__first_name", "user__last_name", "specialties"]
    filterset_fields = ["department"]

    def get_permissions(self):
        return [IsAuthenticated()] if self.action in ("list", "retrieve") else [IsAdmin()]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return TeacherProfile.objects.none()
        session = AcademicSession.current()
        return TeacherProfile.objects.select_related("user", "department").annotate(
            current_load=Count("supervised_internships", filter=Q(supervised_internships__session=session))
        )

    def perform_destroy(self, instance):
        instance.user.delete()

    @extend_schema(request=None, responses=DetailSerializer)
    @action(detail=True, methods=["post"])
    def invite(self, request, pk=None):
        sent = services.invite(self.get_object().user)
        return Response({"detail": "Invitation envoyée." if sent else "Échec d'envoi de l'email (voir SMTP)."})
