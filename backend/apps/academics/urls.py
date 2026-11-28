from rest_framework.routers import DefaultRouter

from .views import AcademicSessionViewSet, DepartmentViewSet, RoomViewSet

router = DefaultRouter()
router.register("departments", DepartmentViewSet)
router.register("sessions", AcademicSessionViewSet)
router.register("rooms", RoomViewSet)
urlpatterns = router.urls
