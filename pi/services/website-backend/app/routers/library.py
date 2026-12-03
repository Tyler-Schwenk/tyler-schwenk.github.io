"""
Library router -- "can I borrow this?" requests from the /library shelf.

Nothing's stored: each request goes straight to Tyler as a plain text email (to
LIBRARY_BORROW_EMAIL), and he answers them himself. When the contact they gave is an email
address it's set as Reply-To, so replying goes straight to them.
"""

import logging
import re

from app.config import settings
from app.mailer import (
    MailNotConfiguredError,
    MailServerError,
    OutgoingEmail,
    mail_configured,
    send_emails,
)
from app.rate_limit import limiter
from app.schemas import LibraryBorrowRequest
from fastapi import APIRouter, HTTPException, Request, status

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/library", tags=["Library"])

# per visitor IP. someone asks for a book or two; this stops a script filling the inbox
BORROW_RATE_LIMIT = "3/minute;10/hour"

# only decides whether to set Reply-To, nothing's rejected for failing it. plain on purpose,
# so anything it lets through is an address the email header can always hold
EMAIL_LIKE_PATTERN = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")

BORROW_SUBJECT = "{name} wants to borrow {title}"
BORROW_TEXT = """{name} wants to borrow a book off your shelf.

Book: {title} by {author}
Contact: {contact}
Their note: {note}"""

NOT_CONFIGURED_DETAIL = "borrow requests aren't set up right now -- message Tyler directly instead"
MAIL_FAILED_DETAIL = "couldn't send your request just now -- try again in a bit, or message Tyler directly"


def borrow_email(borrow: LibraryBorrowRequest) -> OutgoingEmail:
    """
    The email telling Tyler someone wants a book.

    Args:
        borrow: The request from the form.

    Returns:
        OutgoingEmail: Addressed to LIBRARY_BORROW_EMAIL, replying to them when their
            contact looks like an email address.
    """
    body = BORROW_TEXT.format(
        name=borrow.name,
        title=borrow.book_title,
        author=borrow.book_author,
        contact=borrow.contact,
        note=borrow.note or "none",
    )
    headers = {"Reply-To": borrow.contact} if EMAIL_LIKE_PATTERN.match(borrow.contact) else {}
    return OutgoingEmail(
        to=settings.LIBRARY_BORROW_EMAIL,
        subject=BORROW_SUBJECT.format(name=borrow.name, title=borrow.book_title),
        body=body,
        headers=headers,
    )


@router.post("/borrow", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(BORROW_RATE_LIMIT)
async def request_borrow(request: Request, borrow: LibraryBorrowRequest) -> None:
    """
    Emails Tyler that someone wants to borrow a book. async since it waits on the mail
    server, so the visitor hears whether it actually went; there's no db work.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        borrow: The book, their name and contact, and an optional note.

    Raises:
        HTTPException: 503 if mail or LIBRARY_BORROW_EMAIL isn't set up, 502 if the mail
            server couldn't be reached or refused it, 422 for a blank or too-long field,
            429 past the rate limit.
    """
    if not (mail_configured() and settings.LIBRARY_BORROW_EMAIL):
        logger.error("library: got a borrow request but SMTP_HOST, MAIL_FROM or LIBRARY_BORROW_EMAIL isn't set")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=NOT_CONFIGURED_DETAIL)
    try:
        failed = await send_emails([borrow_email(borrow)])
    except (MailNotConfiguredError, MailServerError) as err:
        logger.error(f"library: couldn't send the borrow request for {borrow.book_title!r} ({err})")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=MAIL_FAILED_DETAIL) from err
    if failed:
        logger.error(f"library: the mail server refused the borrow request for {borrow.book_title!r}")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=MAIL_FAILED_DETAIL)
    logger.info(f"library: {borrow.name} asked to borrow {borrow.book_title!r}")
