"""DJ live alert schemas: signups and sending."""

from datetime import datetime

from app.schemas.dj import _one_line
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

# DJ live alerts: emails the admin sends by hand when going live
# the longest an email address can be (RFC 5321's limit on a forward path)
MAX_EMAIL_LENGTH = 254


MAX_DJ_ALERT_SUBJECT_LENGTH = 120


MAX_DJ_ALERT_BODY_LENGTH = 2000


class DjAlertSignup(BaseModel):
    """
    Signing up for live alerts. Without dj_id it's for every dj; with one, only that dj
    (added to whoever they already follow, unless they're already on for all).
    """
    email: EmailStr = Field(..., max_length=MAX_EMAIL_LENGTH)
    dj_id: int | None = Field(None, description="only this dj's live sets; null for every dj")


class DjAlertSignupResult(BaseModel):
    """
    The same answer whether the address is new or already signed up, so the form can't
    be used to check who's on the list.
    """
    email: str


class DjAlertSubscriberRead(BaseModel):
    """
    A subscriber as the DJ admin page lists them: on for every dj, or only the ones in
    followed_dj_ids. Times are naive UTC.
    """
    id: int
    email: str
    all_djs: bool
    followed_dj_ids: list[int] = Field(default_factory=list)
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DjAlertSend(BaseModel):
    """
    An alert from the DJ admin page or a guest dj's page. The subject is squashed onto one
    line (an email header can't hold a line break); blank or missing means the default.
    The body keeps its line breaks, trimmed at the ends, and can't be blank.
    """
    subject: str | None = Field(None, max_length=MAX_DJ_ALERT_SUBJECT_LENGTH)
    body: str = Field(..., max_length=MAX_DJ_ALERT_BODY_LENGTH)

    @field_validator("subject", mode="before")
    @classmethod
    def subject_on_one_line(cls, value: object) -> object:
        """trims and flattens the subject; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("body", mode="before")
    @classmethod
    def trim_body(cls, value: object) -> object:
        """trims the body's ends, keeping its line breaks."""
        return value.strip() if isinstance(value, str) else value

    @field_validator("body")
    @classmethod
    def body_not_blank(cls, value: str) -> str:
        """rejects a body that was empty or only whitespace."""
        if not value:
            raise ValueError("can't be empty -- write what the email should say")
        return value


class DjAlertSendResult(BaseModel):
    """
    How an alert went: how many took it, any address the mail server refused (left out
    for guest djs, who aren't shown the list), how many of those were phones, and the live set it labelled (its subject
    and message became that set's title and description), if one was recording.
    """
    sent: int = Field(..., description="emails and phones together")
    pushed: int = Field(0, description="how many of those were phones")
    failed: list[str]
    failed_count: int = Field(0, description="how many the mail server refused. guests only get this, not the addresses")
    labelled_set_id: int | None = None


class DjAlertAudience(BaseModel):
    """How many an alert would go to right now (everyone on for all, plus the on-air dj's followers), for the send button."""
    subscribers: int = Field(..., description="email addresses and phones together")
    phones: int = Field(0, description="how many of those are phones with the app")
