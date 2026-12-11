"""Page view model: the site's own visitor analytics."""

from app.database import Base
from app.schemas.analytics import MAX_PATH_LENGTH, MAX_VISITOR_ID_LENGTH
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Integer,
    String,
)

MAX_REFERRER_HOST_LENGTH = 255
MAX_WHO_LENGTH = 100
COUNTRY_CODE_LENGTH = 2


class PageView(Base):
    """
    PageView model: one page load or client-side navigation on the website.

    No IPs are kept. A visitor is the random id their browser made and keeps in
    localStorage, so a cleared browser or a second device counts as a new visitor.

    Attributes:
        id: Unique identifier
        visitor_id: The browser's random id
        path: The page, without query string or hash
        viewed_at: When, naive UTC
        login: Who the browser was logged in as (Tyler, Jude, a dj's name), if anyone
        nickname: The den chat name the browser picked, if any
        referrer_host: The other site that linked here, on the first page of a visit
        country: Two-letter country code from cloudflare, if it gave one
        is_mobile: The user agent says it's a phone
    """
    __tablename__ = "page_views"

    id = Column(Integer, primary_key=True, index=True)
    visitor_id = Column(String(MAX_VISITOR_ID_LENGTH), nullable=False, index=True)
    path = Column(String(MAX_PATH_LENGTH), nullable=False)
    viewed_at = Column(DateTime, nullable=False, index=True)
    login = Column(String(MAX_WHO_LENGTH), nullable=True)
    nickname = Column(String(MAX_WHO_LENGTH), nullable=True)
    referrer_host = Column(String(MAX_REFERRER_HOST_LENGTH), nullable=True)
    country = Column(String(COUNTRY_CODE_LENGTH), nullable=True)
    is_mobile = Column(Boolean, default=False, nullable=False)
