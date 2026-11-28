from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.permissions import IsAdminOrReadOnly

from .models import AcademicSession, Department, Room
from .serializers import AcademicSessionSerializer, DepartmentSerializer, RoomSerializer


class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None


class AcademicSessionViewSet(viewsets.ModelViewSet):
    queryset = AcademicSession.objects.all()
    serializer_class = AcademicSessionSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None

    @extend_schema(responses=AcademicSessionSerializer)
    @action(detail=False, methods=["get"])
    def current(self, request):
        session = AcademicSession.current()
        if not session:
            return Response({"detail": "Aucune session active."}, status=404)
        return Response(self.get_serializer(session).data)


class RoomViewSet(viewsets.ModelViewSet):
    queryset = Room.objects.all()
    serializer_class = RoomSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None
    filterset_fields = ["is_active"]
