from rest_framework.permissions import SAFE_METHODS, BasePermission


def _role(request):
    user = request.user
    return getattr(user, "role", None) if user and user.is_authenticated else None


class IsAdmin(BasePermission):
    def has_permission(self, request, view):
        return _role(request) == "ADMIN"


class IsTeacher(BasePermission):
    def has_permission(self, request, view):
        return _role(request) == "TEACHER"


class IsStudent(BasePermission):
    def has_permission(self, request, view):
        return _role(request) == "STUDENT"


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return _role(request) == "ADMIN"
