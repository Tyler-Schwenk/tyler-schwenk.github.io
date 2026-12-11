"""Site analytics schemas: the page view beacon and the admin's summary."""

from datetime import date, datetime

from app.schemas.dj import MAX_DJ_CHAT_NICKNAME_LENGTH
from pydantic import BaseModel, Field

MAX_VISITOR_ID_LENGTH = 64
MAX_PATH_LENGTH = 300
# the browser makes a uuid, 36 characters, so anything much shorter is junk
MIN_VISITOR_ID_LENGTH = 8
# document.referrer can be a long url; only its host is kept
MAX_REFERRER_LENGTH = 2000
# ranges the admin tab offers, the longest one caps the query
MAX_ANALYTICS_DAYS = 365


class PageViewIn(BaseModel):
    """One page view from the site's beacon."""
    visitor_id: str = Field(..., min_length=MIN_VISITOR_ID_LENGTH, max_length=MAX_VISITOR_ID_LENGTH)
    path: str = Field(..., min_length=1, max_length=MAX_PATH_LENGTH, pattern=r"^/")
    referrer: str | None = Field(None, max_length=MAX_REFERRER_LENGTH)
    nickname: str | None = Field(None, max_length=MAX_DJ_CHAT_NICKNAME_LENGTH)


class AnalyticsDay(BaseModel):
    """One day of public traffic, in the admin's timezone."""
    day: date
    views: int
    visitors: int


class AnalyticsCount(BaseModel):
    """Views and distinct visitors for one page, referrer, country or device."""
    key: str
    views: int
    visitors: int


class AnalyticsPerson(BaseModel):
    """Someone the site knows by name (a login or a den chat name), with their traffic."""
    name: str
    views: int
    devices: int
    last_seen: datetime
    last_path: str
    top_paths: list[str]


class AnalyticsSummary(BaseModel):
    """
    The admin's analytics for a range. Every number except `people` leaves out known
    visitors: any browser that has ever been logged in or picked a chat name.
    """
    days: int
    views: int
    visitors: int
    daily: list[AnalyticsDay]
    pages: list[AnalyticsCount]
    referrers: list[AnalyticsCount]
    countries: list[AnalyticsCount]
    devices: list[AnalyticsCount]
    people: list[AnalyticsPerson]
