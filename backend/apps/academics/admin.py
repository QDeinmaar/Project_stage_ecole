from django.contrib import admin

from .models import AcademicSession, Department, Room

admin.site.register(Department)
admin.site.register(Room)


@admin.register(AcademicSession)
class AcademicSessionAdmin(admin.ModelAdmin):
    list_display = ["label", "is_current", "declaration_deadline", "report_deadline", "defense_start", "defense_end"]
