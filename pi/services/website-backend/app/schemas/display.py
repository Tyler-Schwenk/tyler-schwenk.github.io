"""Display kiosk remote control schemas."""

from typing import Annotated

from pydantic import BaseModel, Field

# Display Kiosk Remote Control Schemas
#
# Key names must match what pi/services/surfcam-agent/kiosk_control.py accepts
# (CONTROL_KEYS, plus REMOTE_KEY_PATTERN: preset-<n> jumps to a milkdrop preset,
# preset-next/prev/hold/auto, top-same/tempo/<n> for bpm mode's top screen, and
# dancers-cat/auto to hold the cat on the dancers view),
# which is what the display page's state machine understands, plus the two bpm
# calibration nudges the agent forwards to the bpm agent instead of its log.
DISPLAY_KEY_PATTERN = (
    r"^(tab|escape|backspace|next|prev|b|[1-9]|beat-earlier|beat-later"
    r"|preset-(\d{1,4}|next|prev|hold|auto)|top-(same|tempo|[1-9])|dancers-(cat|auto))$"
)


DisplayKey = Annotated[str, Field(pattern=DISPLAY_KEY_PATTERN)]


# one remote button sends at most a couple of keys (e.g. escape then a shortcut)
MAX_KEYS_PER_PRESS = 4


# a day of button mashing is nowhere near this (the agent caps its own log at 1000)
MAX_KIOSK_LOG_EVENTS = 1000


# the agent cuts preset names to this too
MAX_PRESET_NAME_LENGTH = 200


class DisplayKeysRequest(BaseModel):
    """One remote press: keys the kiosk applies in order, as one change."""
    keys: list[DisplayKey] = Field(..., min_length=1, max_length=MAX_KEYS_PER_PRESS)


class DisplayKeysQueued(BaseModel):
    """Acknowledges a queued press."""
    id: int


class DisplayControlEvent(BaseModel):
    """One key press in the kiosk's log. `at_ms` is epoch ms on the kiosk's clock."""
    key: str
    at_ms: int


class DisplayControlLog(BaseModel):
    """
    The kiosk's key log since its last reset, as the surfcam agent keeps it,
    plus the milkdrop preset the display page says is playing (null when it's
    not on screen).
    """
    session_ms: int
    version: int
    events: list[DisplayControlEvent] = Field(..., max_length=MAX_KIOSK_LOG_EVENTS)
    preset: str | None = Field(None, max_length=MAX_PRESET_NAME_LENGTH)


class DisplayControlState(BaseModel):
    """
    What the admin page shows: the kiosk's latest log and whether it's online.

    `now_ms` is the backend's clock, so the page can correct for its own
    clock being off when working out where the rotation is.
    """
    revision: int
    online: bool
    kiosk_seen_ms: int | None = None
    now_ms: int
    log: DisplayControlLog | None = None


class DisplayCommand(BaseModel):
    """A queued remote press for the agent to add to its log."""
    id: int
    keys: list[str]


class DisplayCommandBatch(BaseModel):
    """The agent's long-poll answer: commands to run, and the cursor to send next."""
    cursor: int
    commands: list[DisplayCommand]
