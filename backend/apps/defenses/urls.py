from rest_framework.routers import DefaultRouter

from .views import DefenseViewSet

router = DefaultRouter()
router.register("defenses", DefenseViewSet, basename="defense")
urlpatterns = router.urls
