from django.conf import settings
from django.core.exceptions import ValidationError


def validate_pdf(file):
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if file.size > max_bytes:
        raise ValidationError(f"Fichier trop volumineux (max {settings.MAX_UPLOAD_MB} Mo).")
    if not file.name.lower().endswith(".pdf"):
        raise ValidationError("Seuls les fichiers PDF sont acceptés.")
    head = file.read(5)
    file.seek(0)
    if head != b"%PDF-":
        raise ValidationError("Le fichier n'est pas un PDF valide.")
