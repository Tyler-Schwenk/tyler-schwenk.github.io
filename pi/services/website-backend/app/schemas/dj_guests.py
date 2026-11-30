"""Guest dj schemas: signing up, their own profile and links, their public page, and the admin's view."""

import re
from datetime import datetime
from urllib.parse import urlparse

from app.schemas.dj import (
    MAX_DJ_GUEST_BIO_LENGTH,
    MAX_DJ_GUEST_NAME_LENGTH,
    DjGuestPublic,
    DjSetRead,
    _one_line,
)
from app.schemas.dj_alerts import MAX_EMAIL_LENGTH
from app.schemas.recipes import normalize_recipe_link
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

# guest dj passwords: long enough to not be guessable, short enough to type on a phone
MIN_DJ_GUEST_PASSWORD_LENGTH = 8


MAX_DJ_GUEST_PASSWORD_LENGTH = 128


# a handle is their login, their profile's address and their icecast mount, so it has to
# be safe in all three: lowercase letters, digits and dashes, not starting or ending in one
DJ_GUEST_HANDLE_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$")


MIN_DJ_GUEST_HANDLE_LENGTH = 2


MAX_DJ_GUEST_HANDLE_LENGTH = 30


# links on their profile: soundcloud, instagram, that kind of thing
MAX_DJ_GUEST_LINKS = 6


MAX_DJ_GUEST_LINK_LABEL_LENGTH = 40


MAX_DJ_GUEST_LINK_URL_LENGTH = 500


MAX_DJ_GUEST_SIGNUP_NOTE_LENGTH = 1000


MAX_TAILSCALE_INVITE_URL_LENGTH = 500


def check_handle(value: str) -> str:
    """
    Lowercases and trims a handle and checks it'll work as a login, a url and a mount.

    Args:
        value: The handle as typed.

    Returns:
        str: The handle, lowercase.

    Raises:
        ValueError: If it has other characters, or starts or ends with a dash.
    """
    handle = value.strip().lower()
    if not DJ_GUEST_HANDLE_PATTERN.match(handle):
        raise ValueError("use lowercase letters, digits and dashes only, not starting or ending with a dash")
    return handle


def check_web_url(value: str) -> str:
    """
    Makes a link clickable (adds https:// to a bare domain) and checks it's a web address.

    Args:
        value: The link as typed.

    Returns:
        str: An absolute http(s) url.

    Raises:
        ValueError: If it's blank or doesn't look like a web address.
    """
    url = normalize_recipe_link(value)
    if url is None:
        raise ValueError("can't be empty -- paste the link")
    parsed = urlparse(url)
    if not parsed.netloc or " " in url or "." not in parsed.netloc:
        raise ValueError(f"{value!r} doesn't look like a web address -- paste the whole link")
    return url


class DjGuestLink(BaseModel):
    """A link on a guest dj's profile: what it says, and where it goes."""
    label: str = Field(..., max_length=MAX_DJ_GUEST_LINK_LABEL_LENGTH)
    url: str = Field(..., max_length=MAX_DJ_GUEST_LINK_URL_LENGTH)

    @field_validator("label", mode="before")
    @classmethod
    def label_on_one_line(cls, value: object) -> object:
        """trims and flattens the label; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("label")
    @classmethod
    def label_not_blank(cls, value: str) -> str:
        """rejects an empty label."""
        if not value:
            raise ValueError("can't be empty -- say what the link is, like SoundCloud")
        return value

    @field_validator("url")
    @classmethod
    def url_is_web(cls, value: str) -> str:
        """makes the url absolute and checks it's a web address."""
        return check_web_url(value)


class DjGuestMe(DjGuestPublic):
    """
    A guest dj's own profile, for their booth: plus their login, email, links, and what
    their butt needs (their mount and stream password), and the tailscale invite Tyler
    left them.
    """
    username: str
    mount: str
    email: str | None = None
    links: list[DjGuestLink] = Field(default_factory=list)
    stream_password: str | None = Field(None, description="what butt sends to their mount; null until one's made")
    tailscale_invite_url: str | None = Field(None, description="tyler's share invite for fart-pi, null until he adds one")

    @field_validator("links", mode="before")
    @classmethod
    def no_links_is_empty(cls, value: object) -> object:
        """a guest without links has null in the table; the site gets an empty list."""
        return [] if value is None else value


class DjGuestProfile(DjGuestPublic):
    """A guest dj's public page: who they are, their links, and every set they've played."""
    links: list[DjGuestLink] = Field(default_factory=list)
    sets: list[DjSetRead]


class DjGuestPasswordChange(BaseModel):
    """A guest dj changing their own password: the one they have now, and the new one."""
    current_password: str = Field(..., max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)
    new_password: str = Field(..., min_length=MIN_DJ_GUEST_PASSWORD_LENGTH, max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)


class DjGuestUpdate(BaseModel):
    """
    A guest dj editing their profile. Only the fields sent change. The name's squashed
    onto one line and can't be blank; a blank or null bio clears it, and so does an
    empty links list.
    """
    name: str | None = Field(None, max_length=MAX_DJ_GUEST_NAME_LENGTH)
    bio: str | None = Field(None, max_length=MAX_DJ_GUEST_BIO_LENGTH)
    email: EmailStr | None = Field(None, max_length=MAX_EMAIL_LENGTH)
    links: list[DjGuestLink] | None = Field(None, max_length=MAX_DJ_GUEST_LINKS)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str | None) -> str | None:
        """rejects a name that was empty or only whitespace (leave it out to keep it)."""
        if value is not None and not value:
            raise ValueError("can't be empty -- the site needs something to call you")
        return value

    @field_validator("bio", mode="before")
    @classmethod
    def trim_bio(cls, value: object) -> object:
        """trims the bio's ends, keeping its line breaks."""
        return value.strip() if isinstance(value, str) else value


class DjGuestSignup(BaseModel):
    """
    Someone asking to be a guest dj. It waits for Tyler to approve it; their handle
    becomes their login, their profile's address and their mount.
    """
    name: str = Field(..., max_length=MAX_DJ_GUEST_NAME_LENGTH)
    handle: str = Field(..., min_length=MIN_DJ_GUEST_HANDLE_LENGTH, max_length=MAX_DJ_GUEST_HANDLE_LENGTH)
    email: EmailStr = Field(..., max_length=MAX_EMAIL_LENGTH)
    password: str = Field(..., min_length=MIN_DJ_GUEST_PASSWORD_LENGTH, max_length=MAX_DJ_GUEST_PASSWORD_LENGTH)
    note: str | None = Field(None, max_length=MAX_DJ_GUEST_SIGNUP_NOTE_LENGTH)

    @field_validator("name", mode="before")
    @classmethod
    def name_on_one_line(cls, value: object) -> object:
        """trims and flattens the name; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        """rejects an empty name."""
        if not value:
            raise ValueError("can't be empty -- what should the site call you?")
        return value

    @field_validator("handle")
    @classmethod
    def handle_is_safe(cls, value: str) -> str:
        """lowercases the handle and checks its characters."""
        return check_handle(value)

    @field_validator("note", mode="before")
    @classmethod
    def trim_note(cls, value: object) -> object:
        """trims the note; blank becomes none."""
        return (value.strip() or None) if isinstance(value, str) else value


class DjGuestAdminRead(BaseModel):
    """A guest dj (or someone asking to be one) as the admin's DJ tab lists them."""
    id: int
    username: str
    name: str
    handle: str
    email: str | None = None
    signup_note: str | None = None
    is_active: bool
    approved_at: datetime | None = Field(None, description="null while the request's waiting")
    created_at: datetime
    photo_id: int | None = None
    has_stream_password: bool
    tailscale_invite_url: str | None = None

    model_config = ConfigDict(from_attributes=True)


def _trim_invite(value: object) -> object:
    """
    Trims a tailscale invite link, blank becoming none, and makes it a web address.

    Args:
        value: The link as pasted.

    Returns:
        object: The url, None for blank, or the value untouched for the type check.
    """
    if not isinstance(value, str):
        return value
    return check_web_url(value) if value.strip() else None


class DjGuestApprove(BaseModel):
    """Approving a request, optionally with the fart-pi share invite to give them."""
    tailscale_invite_url: str | None = Field(None, max_length=MAX_TAILSCALE_INVITE_URL_LENGTH)

    @field_validator("tailscale_invite_url", mode="before")
    @classmethod
    def invite_is_web(cls, value: object) -> object:
        """blank is none, anything else has to be a web address."""
        return _trim_invite(value)


class DjGuestAdminUpdate(BaseModel):
    """
    The admin changing a guest: their login on or off, and their tailscale invite (blank
    clears it). Only the fields sent change.
    """
    is_active: bool | None = None
    tailscale_invite_url: str | None = Field(None, max_length=MAX_TAILSCALE_INVITE_URL_LENGTH)

    @field_validator("tailscale_invite_url", mode="before")
    @classmethod
    def invite_is_web(cls, value: object) -> object:
        """blank is none, anything else has to be a web address."""
        return _trim_invite(value)


class DjGuestPasswordReset(BaseModel):
    """A new login password the admin made for a guest who forgot theirs. Shown once."""
    password: str
