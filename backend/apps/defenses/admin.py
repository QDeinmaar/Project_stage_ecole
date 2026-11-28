from django.contrib import admin

from .models import Defense, JuryMember


class JuryInline(admin.TabularInline):
    model = JuryMember
    extra = 0


@admin.register(Defense)
class DefenseAdmin(admin.ModelAdmin):
    list_display = ["internship", "room", "starts_at", "ends_at", "status", "grade"]
    list_filter = ["status", "room"]
    inlines = [JuryInline]
