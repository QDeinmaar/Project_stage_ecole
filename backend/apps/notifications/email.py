import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def send_email(to, subject, body):
    """Best-effort email. A failing SMTP server never breaks a business action:
    the same information is always stored as an in-app notification too."""
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to] if isinstance(to, str) else to)
        return True
    except Exception:  # noqa: BLE001
        logger.exception("Email to %s failed", to)
        return False
