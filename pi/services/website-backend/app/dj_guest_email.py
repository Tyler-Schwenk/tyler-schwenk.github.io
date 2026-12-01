"""
The two emails dj sign-ups send: telling Tyler someone's asked to join, and telling
them they're in. Plain text only, since they go to one person each and aren't
announcements. Both are sent after the response goes out (FastAPI background tasks), and
a failure is only logged: the request or the approval already happened either way.
"""

import logging

from app.config import settings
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
REQUEST_TEXT = """{name} ({handle}) asked to dj in the den.

Email: {email}
Their note: {note}

Approve or turn it down on the DJ admin page: {admin_url}"""

APPROVED_SUBJECT = "You're in: dj at the den"
APPROVED_TEXT = """Hey {name},

You're approved to dj in the den. Log in with your handle ({handle}) and the password you picked:
{booth_url}

Your booth has everything butt needs to stream, and the setup guide walks through it:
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
