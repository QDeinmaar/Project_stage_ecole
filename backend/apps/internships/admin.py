from django.contrib import admin

from .models import Company, Document, Internship, StatusHistory


class DocumentInline(admin.TabularInline):
    model = Document
    extra = 0


class HistoryInline(admin.TabularInline):
    model = StatusHistory
    extra = 0
    readonly_fields = ["from_status", "to_status", "by", "at", "note"]


@admin.register(Internship)
class InternshipAdmin(admin.ModelAdmin):
    list_display = ["student", "title", "company", "status", "supervisor", "session"]
    list_filter = ["status", "session", "type"]
    search_fields = ["title", "student__email", "student__last_name"]
    inlines = [DocumentInline, HistoryInline]


admin.site.register(Company)
