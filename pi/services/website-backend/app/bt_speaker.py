"""
Talking to the bt speaker service on displaytop, which lets phones play music on the big speakers.

See pi/docs/services/bt-speaker.md.
"""

import logging

import httpx
from app.config import settings

logger = logging.getLogger(__name__)

BT_REQUEST_TIMEOUT_S = 5


class BtSpeakerError(Exception):
    """The bt speaker service couldn't be reached or refused. The message says what to do."""


async def call_bt_speaker(method: str, route: str) -> dict:
    """
    Sends one request to the bt speaker service.

    Args:
        method: HTTP method.
        route: Path on the service, like /pairing/start.

    Returns:
        dict: Its status answer.

    Raises:
        BtSpeakerError: It couldn't be reached or answered with an error.
    """
    try:
        async with httpx.AsyncClient(timeout=BT_REQUEST_TIMEOUT_S) as client:
            response = await client.request(method, f"{settings.BT_SPEAKER_URL}{route}")
    except httpx.HTTPError as exc:
        raise BtSpeakerError(
            f"couldn't reach the bt speaker at {settings.BT_SPEAKER_URL} ({exc!r}) - "
            "is displaytop on? check `systemctl status bt-speaker` there"
        ) from exc
    if not response.is_success:
        logger.error("bt speaker answered %s to %s %s: %s", response.status_code, method, route, response.text)
        raise BtSpeakerError(f"the bt speaker couldn't do {method} {route} ({response.status_code}): {response.text}")
    return response.json()
