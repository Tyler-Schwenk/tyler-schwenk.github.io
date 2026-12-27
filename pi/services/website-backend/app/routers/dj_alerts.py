"""
DJ alerts router -- emails and push notifications telling people the dj stream's live.

Anyone can sign up from the live room with just an email address, and they're on the
list straight away, no confirmation email. They pick every dj (the default) or only one;
an alert goes to everyone on for all, plus whoever follows the dj it's about (the
sender's own live set's, or the earliest one on air when the admin isn't on, or before
anyone is, the sender's own dj profile), and links to that set's live room. The admin can see everyone on the DJ admin page
and take off anyone who shouldn't be there. Alerts never go out on their own: the admin writes one on the DJ admin page and sends it, or a dj
does from their booth (opiumden.live/booth), once per set and only while they're on air. DJs never
see who's on the list. Sending one while a set's recording also makes its subject and
message that set's title and description, since they're usually the same thing (editable
later like any set). The same alert goes to phones with the app (routers/den_push.py), which
works without any email set up. Every email is html styled like the den with a plain text fallback
(app/dj_alert_email.py), and carries an unsubscribe link (to the site's
opiumden.live/alerts page) and one-click unsubscribe headers for mail apps.
"""

import logging
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

from app.config import settings
from app.database import get_db
from app.den_push import ROOM_LINK, PushMessage, alert_devices, send_pushes, shorten
from app.dependencies import DjActor, require_admin, require_dj_or_admin
from app.dj_alert_email import alert_html, alert_text
from app.dj_stream import LiveStream, watcher
from app.kiln_firings import utc_now_naive
from app.mailer import (
    MailNotConfiguredError,
    MailServerError,
    OutgoingEmail,
    mail_configured,
    send_emails,
)
from app.models import DjAlertFollow, DjAlertSubscriber, DjGuest, DjSet
from app.rate_limit import limiter
from app.schemas import (
    DjAlertAudience,
    DjAlertSend,
    DjAlertSendResult,
    DjAlertSignup,
    DjAlertSignupResult,
    DjAlertSubscriberRead,
)
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import or_
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/dj/alerts", tags=["DJ"])

# per visitor IP. a person signs up once; this just stops a script filling the list
SIGNUP_RATE_LIMIT = "5/minute;20/hour"
# random bytes in each subscriber's unsubscribe token (43 url-safe characters)
TOKEN_BYTES = 32

ALERTS_PAGE_PATH = "/alerts"
LIVE_ROOM_PATH = "/room"
# which room the room page opens, like ?room=tracepoint
LIVE_ROOM_PARAM = "room"
# the default subject when nobody with a dj profile is on air
DEFAULT_ALERT_SUBJECT = "Live in the den"
# the default subject with the dj who's on air in it
DJ_ALERT_SUBJECT = "{name}'s live in the den"
# goes in front of a written subject (the set's title) on the email's subject line. the
# defaults above already say they're live, so they go out as they are
LIVE_SUBJECT_PREFIX = "Live now: "

MAIL_NOT_CONFIGURED_DETAIL = "live alerts aren't set up on the pi yet -- SMTP_HOST and MAIL_FROM need setting in the backend's .env"


def unsubscribe_page_url(token: str) -> str:
    """
    A link to the site's alerts page, which unsubscribes when it opens.

    Args:
        token: The subscriber's token.

    Returns:
        str: Like https://opiumden.live/alerts?unsubscribe=abc.
    """
    return f"{settings.DEN_SITE_URL}{ALERTS_PAGE_PATH}?unsubscribe={token}"


def unsubscribe_headers(token: str) -> dict[str, str]:
    """
    The headers that give mail apps their own unsubscribe button (RFC 8058 one-click).

    Args:
        token: The subscriber's token.

    Returns:
        dict[str, str]: List-Unsubscribe pointing at POST /dj/alerts/unsubscribe, and
            List-Unsubscribe-Post saying it's one-click.
    """
    api_url = f"{settings.PUBLIC_API_URL}{router.prefix}/unsubscribe?token={token}"
    return {"List-Unsubscribe": f"<{api_url}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}


def live_room_url(room: str | None) -> str:
    """
    The site's live room an alert links to.

    Args:
        room: The live room's name, or None before anyone's on air (the room page then
            shows whoever's live by the time they click).

    Returns:
        str: Like https://opiumden.live/room?room=tracepoint.
    """
    url = f"{settings.DEN_SITE_URL}{LIVE_ROOM_PATH}"
    return f"{url}?{urlencode({LIVE_ROOM_PARAM: room})}" if room is not None else url


def push_room_link(room: str | None) -> str:
    """live_room_url's page, as a link inside the app."""
    return f"{ROOM_LINK}?{urlencode({LIVE_ROOM_PARAM: room})}" if room is not None else ROOM_LINK


def alert_email(subscriber: DjAlertSubscriber, subject: str, heading: str, body: str, room: str | None) -> OutgoingEmail:
    """
    One subscriber's copy of an alert: the dj's words, the room link, and their own
    unsubscribe link and headers, as html with a plain text fallback.

    Args:
        subscriber: A subscriber.
        subject: The subject line.
        heading: The html's big heading (the set's title, without the subject's prefix).
        body: What the dj wrote.
        room: The live room it's about, None before anyone's on air.

    Returns:
        OutgoingEmail: The alert.
    """
    room_url = live_room_url(room)
    unsubscribe_url = unsubscribe_page_url(subscriber.token)
    return OutgoingEmail(
        to=subscriber.email,
        subject=subject,
        body=alert_text(body, room_url, unsubscribe_url),
        html=alert_html(heading, body, room_url, unsubscribe_url),
        headers=unsubscribe_headers(subscriber.token),
    )


async def send_or_raise(emails: list[OutgoingEmail]) -> list[str]:
    """
    Sends emails, turning mail problems into errors the page can show.

    Args:
        emails: What to send.

    Returns:
        list[str]: The addresses the mail server refused.

    Raises:
        HTTPException: 503 if mail isn't configured, 502 if the mail server can't be reached.
    """
    try:
        return await send_emails(emails)
    except MailNotConfiguredError as err:
        raise HTTPException(status_code=503, detail=MAIL_NOT_CONFIGURED_DETAIL) from err
    except MailServerError as err:
        logger.error(f"dj alerts: {err}")
        raise HTTPException(
            status_code=502,
            detail="couldn't reach the mail server, nothing was sent -- check the backend logs",
        ) from err


@router.post("/signup", response_model=DjAlertSignupResult, status_code=status.HTTP_202_ACCEPTED)
@limiter.limit(SIGNUP_RATE_LIMIT)
def sign_up(request: Request, signup: DjAlertSignup, db: Session = Depends(get_db)) -> DjAlertSignupResult:
    """
    Puts an address on the live alerts list, for every dj or only one. Nothing's
    emailed; the next alert is the first they hear. Answers the same whether it's new or
    already on the list. Signing up again only ever widens it: all djs wins over any one,
    and another dj is added to the ones they follow.

    Args:
        request: Incoming request (the rate limiter keys on its IP).
        signup: The email address, and the dj if it's only for one.
        db: Database session.

    Returns:
        DjAlertSignupResult: The address, as it was saved.

    Raises:
        HTTPException: 503 if mail isn't configured (no alert could ever reach them),
            404 for a dj that isn't on, 422 for a bad address, 429 past the rate limit.
    """
    if not mail_configured():
        raise HTTPException(status_code=503, detail=MAIL_NOT_CONFIGURED_DETAIL)
    if signup.dj_id is not None:
        check_followable(db, signup.dj_id)
    email = signup.email.lower()
    subscriber = db.query(DjAlertSubscriber).filter(DjAlertSubscriber.email == email).first()
    if subscriber is None:
        subscriber = DjAlertSubscriber(
            email=email,
            token=secrets.token_urlsafe(TOKEN_BYTES),
            all_djs=signup.dj_id is None,
            created_at=utc_now_naive(),
        )
        db.add(subscriber)
    elif signup.dj_id is None:
        subscriber.all_djs = True
    if signup.dj_id is not None and signup.dj_id not in subscriber.followed_dj_ids:
        subscriber.follows.append(DjAlertFollow(guest_id=signup.dj_id))
    db.commit()
    logger.info(f"dj alerts: {email} signed up ({'dj ' + str(signup.dj_id) if signup.dj_id else 'all djs'})")
    return DjAlertSignupResult(email=email)


def check_followable(db: Session, dj_id: int) -> None:
    """
    Makes sure a dj can be followed: approved and on, like the ones the site lists.

    Args:
        db: Database session.
        dj_id: The dj's id.

    Raises:
        HTTPException: 404 if there's no such dj on the site.
    """
    dj = db.get(DjGuest, dj_id)
    if dj is None or dj.approved_at is None or not dj.is_active:
        raise HTTPException(status_code=404, detail=f"no dj {dj_id} to follow -- reload the page and pick again")


@router.post("/unsubscribe", status_code=status.HTTP_204_NO_CONTENT)
def unsubscribe(token: str, db: Session = Depends(get_db)) -> None:
    """
    Unsubscribes, from the site's page or a mail app's one-click button (which posts
    `List-Unsubscribe=One-Click` as a form; the body's ignored). Answers the same if
    they're already gone, so a second click never looks like an error.

    Args:
        token: The subscriber's token.
        db: Database session.

    Side effects:
        Deletes the subscriber.
    """
    subscriber = db.query(DjAlertSubscriber).filter(DjAlertSubscriber.token == token).first()
    if subscriber is None:
        return
    db.delete(subscriber)
    db.commit()
    logger.info(f"dj alerts: {subscriber.email} unsubscribed")


@router.get("/subscribers", response_model=list[DjAlertSubscriberRead], dependencies=[Depends(require_admin)])
def list_subscribers(db: Session = Depends(get_db)) -> list[DjAlertSubscriber]:
    """
    Everyone signed up, newest first (admin only).

    Args:
        db: Database session.

    Returns:
        list[DjAlertSubscriber]: The subscribers.
    """
    return db.query(DjAlertSubscriber).order_by(DjAlertSubscriber.created_at.desc()).all()


@router.delete("/subscribers/{subscriber_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_subscriber(subscriber_id: int, db: Session = Depends(get_db)) -> None:
    """
    Takes someone off the list (admin only).

    Args:
        subscriber_id: The subscriber's id.
        db: Database session.

    Raises:
        HTTPException: 404 if there's no such subscriber.
    """
    subscriber = db.get(DjAlertSubscriber, subscriber_id)
    if subscriber is None:
        raise HTTPException(status_code=404, detail=f"no alert subscriber with id {subscriber_id}")
    db.delete(subscriber)
    db.commit()
    logger.info(f"dj alerts: admin removed {subscriber.email}")


def alert_stream(actor: DjActor) -> LiveStream | None:
    """
    The live stream an alert's about: the sender's own if they're on air, or for the
    admin when he isn't, the earliest one on air.

    Args:
        actor: Who's sending.

    Returns:
        LiveStream | None: The stream, or None when it's about nobody on air.
    """
    streams = list(watcher.streams.values())
    own_guest_id = actor.guest.id if actor.guest is not None else None
    own = [stream for stream in streams if own_guest_id is not None and stream.guest_id == own_guest_id]
    if own:
        return own[0]
    if actor.is_admin and streams:
        return streams[0]
    return None


def alert_set(db: Session, actor: DjActor) -> DjSet | None:
    """
    The set that's recording on the stream an alert's about (alert_stream).

    Args:
        db: Database session.
        actor: Who's sending.

    Returns:
        DjSet | None: The set, or None when it's about nothing that's recording.
    """
    stream = alert_stream(actor)
    set_id = stream.recording_set_id if stream is not None else None
    return db.get(DjSet, set_id) if set_id is not None else None


def default_alert_subject(db: Session, actor: DjActor) -> str:
    """
    The subject an alert gets without one written: the dj it's about by name (alert_dj),
    or a plain one.

    Args:
        db: Database session.
        actor: Who's sending.

    Returns:
        str: Like "Tracepoint's live in the den".
    """
    dj = alert_dj(db, actor)
    return DJ_ALERT_SUBJECT.format(name=dj.name) if dj is not None else DEFAULT_ALERT_SUBJECT


def alert_dj(db: Session, actor: DjActor) -> DjGuest | None:
    """
    The dj an alert's about: the one on its set (alert_set), or with no set, the sender's
    own dj profile (the admin can send before anyone's on).

    Args:
        db: Database session.
        actor: Who's sending.

    Returns:
        DjGuest | None: The dj, or None when it's about nobody in particular.
    """
    on_air = alert_set(db, actor)
    if on_air is not None and on_air.dj is not None:
        return on_air.dj
    return actor.guest


def guest_alert_set(db: Session, actor: DjActor) -> DjSet:
    """
    The set a guest dj's alert is for: theirs, on air right now, and not alerted yet.

    Args:
        db: Database session.
        actor: The guest dj sending.

    Returns:
        DjSet: Their live set.

    Raises:
        HTTPException: 409 if they're not on air, or already sent one for this set.
    """
    dj_set = alert_set(db, actor)
    if dj_set is None or dj_set.dj is None or dj_set.dj.id != actor.guest.id:
        raise HTTPException(
            status_code=409,
            detail="you can only send an alert while you're on air -- start streaming, then send it",
        )
    if dj_set.guest_link.alert_sent_at is not None:
        raise HTTPException(status_code=409, detail="you've already sent an alert for this set, one per set")
    return dj_set


def label_live_set(db: Session, alert: DjAlertSend, actor: DjActor) -> int | None:
    """
    Makes an alert's subject and message the title and description of the set it's
    about (alert_set), if there is one. A blank subject leaves the title alone (the
    default subject isn't much of a title). Commits.

    Args:
        db: Database session.
        alert: The alert being sent.
        actor: Who's sending.

    Returns:
        int | None: The set's id, or None when it's about nothing that's recording.
    """
    dj_set = alert_set(db, actor)
    if dj_set is None:
        return None
    if alert.subject:
        dj_set.title = alert.subject
    dj_set.description = alert.body
    db.commit()
    logger.info(f"dj alerts: labelled live set {dj_set.id} from the alert")
    return dj_set.id


def alert_recipients(db: Session, dj: DjGuest | None) -> list[DjAlertSubscriber]:
    """
    Everyone an alert about a dj goes to: those on for every dj, plus that dj's followers.

    Args:
        db: Database session.
        dj: The dj it's about (alert_dj), None for only those on for all.

    Returns:
        list[DjAlertSubscriber]: The subscribers.
    """
    query = db.query(DjAlertSubscriber)
    if dj is None:
        return query.filter(DjAlertSubscriber.all_djs.is_(True)).all()
    return query.filter(
        or_(DjAlertSubscriber.all_djs.is_(True), DjAlertSubscriber.follows.any(DjAlertFollow.guest_id == dj.id))
    ).all()


@router.get("/audience", response_model=DjAlertAudience)
def get_audience(
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> DjAlertAudience:
    """
    How many people an alert would go to right now (the admin or a dj), for the send
    button: everyone on for all, plus the followers of the dj it'd be about (alert_dj).
    Just the count, so djs never see who's on the list.

    Args:
        actor: Who's asking.
        db: Database session.

    Returns:
        DjAlertAudience: How many it'd go to.
    """
    dj = alert_dj(db, actor)
    phones = len(alert_devices(db, dj))
    return DjAlertAudience(subscribers=len(alert_recipients(db, dj)) + phones, phones=phones)


@dataclass(frozen=True)
class PreparedAlert:
    """
    An alert ready to go out.

    Attributes:
        emails: Each subscriber's copy.
        pushes: Each phone's.
        labelled_set_id: The set that got its title and description from it, if any.
        summary: Who's sending what, for the log.
        guest_set: The guest's set it's for, None for the admin.
    """
    emails: list[OutgoingEmail]
    pushes: list[PushMessage]
    labelled_set_id: int | None
    summary: str
    guest_set: DjSet | None


def _prepare_send(db: Session, alert: DjAlertSend, actor: DjActor) -> PreparedAlert:
    """
    Everything an alert needs from the db before it goes out: checks a guest may send,
    labels the live set, builds each subscriber's email, and marks a guest's alert as
    sent. Runs in the threadpool so none of it blocks the event loop.

    Args:
        db: Database session.
        alert: The subject and message.
        actor: Who's sending.

    Returns:
        PreparedAlert: The emails and pushes, and what sending them needs to know.

    Raises:
        HTTPException: 409 with nobody signed up, or for a guest who's off air or already
            sent one this set.
    """
    guest_set = None if actor.is_admin else guest_alert_set(db, actor)
    labelled_set_id = label_live_set(db, alert, actor)
    dj = alert_dj(db, actor)
    subscribers = alert_recipients(db, dj)
    devices = alert_devices(db, dj)
    if not subscribers and not devices:
        raise HTTPException(status_code=409, detail="nobody's signed up for this dj yet, so there's no one to send to")
    default_subject = default_alert_subject(db, actor)
    heading = alert.subject or default_subject
    subject = f"{LIVE_SUBJECT_PREFIX}{alert.subject}" if alert.subject else default_subject
    # marked before sending, so a guest can't send twice by clicking again while it's going out
    if guest_set is not None:
        guest_set.guest_link.alert_sent_at = utc_now_naive()
        db.commit()
    # built after the commit on purpose: that expires the subscribers, and reading them here
    # reloads them on this thread instead of on the event loop
    stream = alert_stream(actor)
    room = stream.room if stream is not None else None
    emails = [alert_email(subscriber, subject, heading, alert.body, room) for subscriber in subscribers]
    pushes = [PushMessage(device.token, subject, shorten(alert.body), push_room_link(room)) for device in devices]
    sender = "admin" if actor.is_admin else actor.guest.username
    return PreparedAlert(
        emails=emails,
        pushes=pushes,
        labelled_set_id=labelled_set_id,
        summary=f"{sender} sent {subject!r}",
        guest_set=guest_set,
    )


def _undo_guest_mark(db: Session, guest_set: DjSet) -> None:
    """
    Gives a guest their alert back after nothing went out.

    Args:
        db: Database session.
        guest_set: The guest's set that was marked as alerted.
    """
    guest_set.guest_link.alert_sent_at = None
    db.commit()


@router.post("/send", response_model=DjAlertSendResult)
async def send_alert(
    alert: DjAlertSend,
    actor: DjActor = Depends(require_dj_or_admin),
    db: Session = Depends(get_db),
) -> DjAlertSendResult:
    """
    Emails every subscriber and pushes to every phone that wants it (the admin, or a guest dj while they're on air,
    once per set). Each gets their own copy with their own unsubscribe link. Takes about
    SEND_INTERVAL_S per subscriber, so the request stays open until they've all gone. If
    a set's recording, the subject and message become its title and description first
    (label_live_set), whether or not it then goes out. Phones go first, since they're
    quick, and once any have it the alert counts as sent even if the emails then fail. The db work runs in the
    threadpool (_prepare_send); only the mail sending is awaited here.

    Args:
        alert: The subject (blank for the default) and what to say.
        actor: Who's sending.
        db: Database session.

    Returns:
        DjAlertSendResult: How many went, any address the mail server refused (only the
            count for a guest), and the set it labelled.

    Raises:
        HTTPException: 409 with nobody signed up, or for a guest who's off air or already
            sent one this set. With no phones to reach, 503 if mail isn't configured, 502 if
            the mail server can't be reached.
    """
    prepared = await run_in_threadpool(_prepare_send, db, alert, actor)
    pushed = await send_pushes(prepared.pushes)
    try:
        failed = await send_or_raise(prepared.emails) if prepared.emails else []
    except HTTPException:
        if pushed == 0:
            # nothing went out, so the guest gets to try again
            if prepared.guest_set is not None:
                await run_in_threadpool(_undo_guest_mark, db, prepared.guest_set)
            raise
        failed = [email.to for email in prepared.emails]
    emailed = len(prepared.emails) - len(failed)
    logger.info(
        f"dj alerts: {prepared.summary} to {emailed} of {len(prepared.emails)} emails, {pushed} of {len(prepared.pushes)} phones"
    )
    return DjAlertSendResult(
        sent=emailed + pushed,
        pushed=pushed,
        failed=failed if actor.is_admin else [],
        failed_count=len(failed),
        labelled_set_id=prepared.labelled_set_id,
    )
