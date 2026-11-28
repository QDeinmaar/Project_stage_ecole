from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from apps.notifications.email import send_email


def token_link(user, path):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.FRONTEND_URL}/{path}/{uid}/{token}"


def send_invite(user):
    link = token_link(user, "activate")
    return send_email(
        user.email,
        "Activez votre compte - Gestion des stages",
        f"Bonjour {user.first_name},\n\n"
        f"Un compte a été créé pour vous sur la plateforme de gestion des stages.\n"
        f"Choisissez votre mot de passe ici :\n{link}\n\n"
        f"Ce lien expire après utilisation.",
    )


def send_password_reset(user):
    link = token_link(user, "reset-password")
    return send_email(
        user.email,
        "Réinitialisation du mot de passe",
        f"Bonjour {user.first_name},\n\nPour choisir un nouveau mot de passe :\n{link}\n\n"
        f"Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
    )
