"""
The emails dj logins send: telling Tyler someone's asked to join, telling them they're
in, and a link to set a new password when they've forgotten theirs. Plain text only, since they go to one person each and aren't
announcements. Both are sent after the response goes out (FastAPI background tasks), and
a failure is only logged: the request or the approval already happened either way.
"""

import logging

from app.config import settings
from app.dj_password_reset import RESET_TOKEN_LIFETIME_MIN, reset_url
from app.mailer import (
    MailNotConfiguredError,
    MailServerError,
    OutgoingEmail,
    mail_configured,
    send_emails,
)
from app.models import DjGuest

logger = logging.getLogger(__name__)

# the site's dj booth (website/app/opium-den/live/booth)
GUEST_AREA_PATH = "/opium-den/live/booth"
GUEST_GUIDE_PATH = f"{GUEST_AREA_PATH}/guide"
# tyler's dj admin in the den (website/app/opium-den/live/admin)
DJ_ADMIN_PATH = "/opium-den/live/admin"

REQUEST_SUBJECT = "{name} wants to dj in the den"
REQUEST_TEXT = """{name} ({handle}) made an account to dj in the den.

Email: {email}
Their note: {note}

Approve or turn it down on the DJ admin page: {admin_url}"""

APPROVED_SUBJECT = "You're in: dj at the den"
APPROVED_TEXT = """Hey {name},

You're approved to dj in the den. Log in with your handle ({handle}) and the password you picked:
{booth_url}

Your booth's setup checklist has everything you need to stream. If you get stuck, the guide has fixes:
{guide_url}
{tailscale}
See you on the decks."""
APPROVED_TAILSCALE = """
Before you can stream, accept this invite to the den's streaming server (it needs a free Tailscale account):
{invite_url}
"""
APPROVED_NO_TAILSCALE = """
Tyler will send you an invite to the den's streaming server (over Tailscale) next; it'll show up in your booth too.
"""

RESET_SUBJECT = "Reset your den password"
RESET_TEXT = """Hey {name},

Someone (hopefully you) asked to reset the password for your den booth ({handle}). Set a new one here:
{reset_url}

The link works once, for the next {minutes} minutes. If you didn't ask, ignore this; your password stays as it is."""


def reset_notice(guest: DjGuest) -> OutgoingEmail:
    """
    The email with a link to set a new login password, for a dj who forgot theirs. Only
    made for a dj who can_reset, so they've an email.

    Args:
        guest: The dj.

    Returns:
        OutgoingEmail: The email.
    """
    body = RESET_TEXT.format(
        name=guest.name,
        handle=guest.username,
        reset_url=reset_url(guest),
        minutes=RESET_TOKEN_LIFETIME_MIN,
    )
    return OutgoingEmail(to=guest.email, subject=RESET_SUBJECT, body=body)


def request_notice(guest: DjGuest) -> OutgoingEmail | None:
    """
    The email telling Tyler someone's asked to be a dj.

    Args:
        guest: The waiting request.

    Returns:
        OutgoingEmail | None: The email, or None when DJ_GUEST_REQUEST_EMAIL isn't set.
    """
    if not settings.DJ_GUEST_REQUEST_EMAIL:
        return None
    body = REQUEST_TEXT.format(
        name=guest.name,
        handle=guest.mount,
        email=guest.email or "none given",
        note=guest.signup_note or "none",
        admin_url=f"{settings.SITE_URL}{DJ_ADMIN_PATH}",
    )
    return OutgoingEmail(to=settings.DJ_GUEST_REQUEST_EMAIL, subject=REQUEST_SUBJECT.format(name=guest.name), body=body)


def approved_notice(guest: DjGuest) -> OutgoingEmail | None:
    """
    The email telling a dj they're approved, with where to log in, the setup guide,
    and the tailscale invite when Tyler gave one.

    Args:
        guest: The guest, just approved.

    Returns:
        OutgoingEmail | None: The email, or None when they didn't give an address.
    """
    if not guest.email:
        return None
    tailscale = (
        APPROVED_TAILSCALE.format(invite_url=guest.tailscale_invite_url)
        if guest.tailscale_invite_url
        else APPROVED_NO_TAILSCALE
    )
    body = APPROVED_TEXT.format(
        name=guest.name,
        handle=guest.username,
        booth_url=f"{settings.SITE_URL}{GUEST_AREA_PATH}",
        guide_url=f"{settings.SITE_URL}{GUEST_GUIDE_PATH}",
        tailscale=tailscale,
    )
    return OutgoingEmail(to=guest.email, subject=APPROVED_SUBJECT, body=body)


async def send_quietly(email: OutgoingEmail | None) -> None:
    """
    Sends one email if there is one and mail's set up, logging instead of raising.

    Args:
        email: The email, or None to do nothing.

    Side effects:
        Sends the email over SMTP.
    """
    if email is None:
        return
    if not mail_configured():
        logger.info(f"dj guests: mail isn't set up, not sending {email.subject!r}")
        return
    try:
        failed = await send_emails([email])
    except (MailNotConfiguredError, MailServerError) as err:
        logger.error(f"dj guests: couldn't send {email.subject!r} to {email.to} ({err})")
        return
    if failed:
        logger.error(f"dj guests: the mail server refused {email.subject!r} to {email.to}")
