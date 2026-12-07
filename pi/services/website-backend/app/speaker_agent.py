"""
Talking to the speaker agent on displaytop, which plays every sound in the house.

Clips are wavs named by their sha256. Playing one the agent doesn't have yet gets a 404, so
it's uploaded and tried again. Only one clip plays at a time; anything else gets a 409 until
it's done. Each clip has an owner, and only its owner can stop it.
See pi/docs/services/speaker-agent.md.
"""

import asyncio
import hashlib
import logging
from collections.abc import Callable

import httpx
from app.config import settings

logger = logging.getLogger(__name__)

AGENT_REQUEST_TIMEOUT_S = 5
# a 15 mb wav over wifi
AGENT_UPLOAD_TIMEOUT_S = 60

HTTP_NOT_FOUND = 404
HTTP_CONFLICT = 409


class SpeakerUnavailableError(Exception):
    """A clip can't play: the agent's unreachable or refused it. The message says what to do."""


class SpeakersBusyError(Exception):
    """Another service has the speakers right now."""


def clip_id(wav: bytes) -> str:
    """
    The name the agent knows a wav by.

    Args:
        wav: The whole file.

    Returns:
        str: Its hex sha256.
    """
    return hashlib.sha256(wav).hexdigest()


async def call_agent(method: str, route: str, timeout_s: float = AGENT_REQUEST_TIMEOUT_S, content: bytes | None = None) -> httpx.Response:
    """
    Sends one request to the speaker agent.

    Args:
        method: HTTP method.
        route: Path on the agent.
        timeout_s: How long to wait for an answer.
        content: Request body, if any.

    Returns:
        httpx.Response: Its answer, whatever the status.

    Raises:
        SpeakerUnavailableError: It couldn't be reached.
    """
    try:
        async with httpx.AsyncClient(timeout=timeout_s) as client:
            return await client.request(method, f"{settings.SPEAKER_AGENT_URL}{route}", content=content)
    except httpx.HTTPError as exc:
        raise SpeakerUnavailableError(
            f"couldn't reach the speaker agent at {settings.SPEAKER_AGENT_URL} ({exc!r}) - "
            "is displaytop on? check `systemctl status speaker-agent` there"
        ) from exc


def agent_failure(response: httpx.Response, owner: str, doing: str) -> SpeakerUnavailableError:
    """
    Builds the error for an answer the agent shouldn't have given, and logs it.

    Args:
        response: The agent's answer.
        owner: Who was asking, like "entrance".
        doing: What was being tried, like "start the song".

    Returns:
        SpeakerUnavailableError: Ready to raise.
    """
    logger.error("%s: speaker agent answered %s trying to %s: %s", owner, response.status_code, doing, response.text)
    return SpeakerUnavailableError(f"the speaker agent couldn't {doing} ({response.status_code}): {response.text}")


async def upload_clip(owner: str, wav: bytes) -> None:
    """
    Stores a wav on the speaker agent.

    Args:
        owner: Who it's for, for the logs.
        wav: The file.

    Raises:
        SpeakerUnavailableError: The agent wouldn't take it.
    """
    response = await call_agent("PUT", f"/clips/{clip_id(wav)}", AGENT_UPLOAD_TIMEOUT_S, wav)
    if not response.is_success:
        raise agent_failure(response, owner, "store the clip")
    logger.info("%s: uploaded %d bytes to the speaker agent", owner, len(wav))


async def play_clip(owner: str, clip: str, load_wav: Callable[[], bytes]) -> None:
    """
    Starts a clip, uploading it first if the agent doesn't have it.

    Args:
        owner: Who's playing it; only they can stop it.
        clip: Its sha256 (clip_id).
        load_wav: Gets the file, run in a thread and only when the agent lacks it, so a
            big wav isn't read on every play.

    Raises:
        SpeakersBusyError: Another clip is playing.
        SpeakerUnavailableError: The agent can't be reached or can't play it.

    Side effects:
        Plays audio through the big speakers.
    """
    response = await call_agent("POST", f"/play/{owner}/{clip}")
    if response.status_code == HTTP_NOT_FOUND:
        await upload_clip(owner, await asyncio.to_thread(load_wav))
        response = await call_agent("POST", f"/play/{owner}/{clip}")
    if response.status_code == HTTP_CONFLICT:
        raise SpeakersBusyError(response.json()["error"])
    if not response.is_success:
        raise agent_failure(response, owner, "start the clip")
