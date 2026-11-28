from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import CompanyViewSet, DashboardView, DocumentViewSet, InternshipViewSet

router = DefaultRouter()
router.register("companies", CompanyViewSet)
router.register("internships", InternshipViewSet, basename="internship")
router.register("documents", DocumentViewSet, basename="document")
urlpatterns = [path("dashboard/", DashboardView.as_view())] + router.urls
