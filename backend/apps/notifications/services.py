from django.conf import settings
from django.db import transaction

from .email import send_email
from .models import Notification


def notify(users, title, body="", link="", email=True):
    """Create an in-app notification for each user and email them after the transaction commits."""
    if not isinstance(users, (list, tuple, set)):
        users = [users]
    users = [u for u in users if u is not None]
    Notification.objects.bulk_create([Notification(user=u, title=title, body=body, link=link) for u in users])
    if email:
        def _send():
            for u in users:
                url = f"\n\n{settings.FRONTEND_URL}{link}" if link else ""
                send_email(u.email, title, f"Bonjour {u.first_name},\n\n{body}{url}")
        transaction.on_commit(_send)


def notify_admins(title, body="", link="", email=False):
    from apps.accounts.models import User

    notify(list(User.objects.filter(role=User.Role.ADMIN, is_active=True)), title, body, link, email)
