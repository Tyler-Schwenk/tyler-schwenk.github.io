"""
Push notifications to phones with the app, through Expo's push service, which passes them
on to Apple and Google. A phone only gets one when a dj sends a live alert
(routers/dj_alerts.py), or about its own dj account.
"""

import logging
from dataclasses import dataclass

import httpx
from app.database import SessionLocal
from app.models import DenMember, DenPushDevice, DenPushFollow, DjGuest
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import or_
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
EXPO_TIMEOUT_S = 15.0
# the most messages expo takes in one request
EXPO_BATCH_SIZE = 100
# what expo calls a phone that's deleted the app or turned notifications off
GONE_ERROR = "DeviceNotRegistered"
# the app's android notification channel (mobile/src/features/notifications/push.ts)
LIVE_CHANNEL = "live"
MAX_PUSH_BODY_LENGTH = 180
# where a tap goes in the app, the same paths as the den's site
ROOM_LINK = "/room"
BOOTH_LINK = "/booth"


@dataclass(frozen=True)
class PushMessage:
    """
    One notification for one phone.

    Attributes:
        token: The phone's Expo push token.
        title: The bold line.
        body: The rest.
        link: Where tapping it goes in the app, like "/room?room=tracepoint".
    """
    token: str
    title: str
    body: str
    link: str

    def as_expo(self) -> dict:
        """how expo's api takes it."""
        return {
            "to": self.token,
            "title": self.title,
            "body": self.body,
            "data": {"link": self.link},
            "sound": "default",
            "channelId": LIVE_CHANNEL,
            "priority": "high",
        }


def shorten(text: str) -> str:
    """
    Cuts an alert's message to what a notification shows.

    Args:
        text: The message.

    Returns:
        str: On one line, ending in an ellipsis if it was cut.
    """
    text = " ".join(text.split())
    return text if len(text) <= MAX_PUSH_BODY_LENGTH else f"{text[: MAX_PUSH_BODY_LENGTH - 3].rstrip()}..."


def alert_devices(db: Session, dj: DjGuest | None) -> list[DenPushDevice]:
    """
    Every phone an alert about a dj goes to: those on for every dj, plus that dj's followers.

    Args:
        db: Database session.
        dj: The dj it's about, None for only those on for all.

    Returns:
        list[DenPushDevice]: The phones.
    """
    wants_it = DenPushDevice.all_djs.is_(True)
    if dj is not None:
        wants_it = or_(wants_it, DenPushDevice.follows.any(DenPushFollow.guest_id == dj.id))
    return db.query(DenPushDevice).filter(wants_it).all()


def member_pushes(db: Session, member: DenMember, title: str, body: str, link: str) -> list[PushMessage]:
    """
    The same notification for every phone a member's logged in on.

    Args:
        db: Database session.
        member: Who it's for.
        title: The bold line.
        body: The rest.
        link: Where tapping it goes.

    Returns:
        list[PushMessage]: One per phone, not sent yet (send_pushes).
    """
    devices = db.query(DenPushDevice).filter(DenPushDevice.member_id == member.id)
    return [PushMessage(device.token, title, body, link) for device in devices]


def _forget_devices(tokens: list[str]) -> None:
    """
    Drops phones that can't be reached any more.

    Args:
        tokens: Their push tokens.
    """
    with SessionLocal() as db:
        for device in db.query(DenPushDevice).filter(DenPushDevice.token.in_(tokens)):
            db.delete(device)
        db.commit()
    logger.info(f"den push: dropped {len(tokens)} phones that are gone")


async def _send_batch(client: httpx.AsyncClient, batch: list[PushMessage]) -> list[dict]:
    """
    Sends up to EXPO_BATCH_SIZE notifications.

    Args:
        client: The http client.
        batch: The notifications.

    Returns:
        list[dict]: Expo's ticket for each, in order. Empty if the request failed, which is logged.
    """
    try:
        response = await client.post(EXPO_PUSH_URL, json=[message.as_expo() for message in batch])
        response.raise_for_status()
        return response.json()["data"]
    except (httpx.HTTPError, ValueError, KeyError) as err:
        logger.error(f"den push: expo didn't take {len(batch)} notifications ({err!r}) -- check the pi's internet and status.expo.dev")
        return []


async def send_pushes(messages: list[PushMessage]) -> int:
    """
    Sends notifications, and forgets the phones that are gone. Never raises: a phone that
    can't be reached is only logged.

    Args:
        messages: What to send.

    Returns:
        int: How many expo took.
    """
    sent = 0
    gone: list[str] = []
    async with httpx.AsyncClient(timeout=EXPO_TIMEOUT_S) as client:
        for start in range(0, len(messages), EXPO_BATCH_SIZE):
            batch = messages[start : start + EXPO_BATCH_SIZE]
            for message, ticket in zip(batch, await _send_batch(client, batch), strict=False):
                if ticket.get("status") == "ok":
                    sent += 1
                    continue
                error = (ticket.get("details") or {}).get("error")
                if error == GONE_ERROR:
                    gone.append(message.token)
                else:
                    logger.error(f"den push: expo refused a notification ({error}: {ticket.get('message')})")
    if gone:
        await run_in_threadpool(_forget_devices, gone)
    return sent
