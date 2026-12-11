"""
Analytics router -- the website's page view beacon, and the admin's summary of it.

The beacon is open to anyone (rate limited per IP). It sends whatever login the browser
holds, so views get labeled with who's logged in; see pi/docs/services/analytics.md.
"""

from datetime import UTC, datetime, timedelta

from app.analytics import (
    clean_country,
    clean_path,
    is_bot,
    is_mobile,
    range_start,
    referrer_host,
    summarize,
    visitor_names,
)
from app.database import get_db
from app.dependencies import login_name, optional_bearer_scheme, require_admin
from app.models import PageView
from app.rate_limit import limiter
from app.schemas import MAX_ANALYTICS_DAYS, AnalyticsSummary, PageViewIn
from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import or_
from sqlalchemy.orm import Session

router = APIRouter(prefix="/analytics", tags=["Analytics"])

# a quick clicker moving around the site stays well under this
PAGE_VIEW_RATE_LIMIT = "60/minute"
# cloudflare adds the visitor's country to every request through the tunnel
COUNTRY_HEADER = "cf-ipcountry"
DEFAULT_ANALYTICS_DAYS = 30
# javascript's getTimezoneOffset runs from -14 h to +12 h
MAX_TZ_OFFSET_MIN = 14 * 60


def utc_now() -> datetime:
    """Naive UTC now, how page views store their time."""
    return datetime.now(UTC).replace(tzinfo=None)


@router.post("/views", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(PAGE_VIEW_RATE_LIMIT)
def record_view(
    request: Request,
    view: PageViewIn,
    credentials: HTTPAuthorizationCredentials | None = Depends(optional_bearer_scheme),
    db: Session = Depends(get_db),
) -> None:
    """
    Logs one page view. Bots are quietly dropped.

    Args:
        request: Incoming request, for the user agent and country (and the rate limiter).
        view: The page and the browser's visitor id.
        credentials: The browser's login, if it has one, to label the view with.
        db: Database session.
    """
    user_agent = request.headers.get("user-agent", "")
    if is_bot(user_agent):
        return
    token = credentials.credentials if credentials else None
    db.add(
        PageView(
            visitor_id=view.visitor_id,
            path=clean_path(view.path),
            viewed_at=utc_now(),
            login=login_name(db, token),
            nickname=(view.nickname or "").strip() or None,
            referrer_host=referrer_host(view.referrer),
            country=clean_country(request.headers.get(COUNTRY_HEADER)),
            is_mobile=is_mobile(user_agent),
        )
    )
    db.commit()


@router.get("/summary", response_model=AnalyticsSummary, dependencies=[Depends(require_admin)])
def get_summary(
    days: int = Query(DEFAULT_ANALYTICS_DAYS, ge=1, le=MAX_ANALYTICS_DAYS),
    tz_offset_min: int = Query(0, ge=-MAX_TZ_OFFSET_MIN, le=MAX_TZ_OFFSET_MIN),
    db: Session = Depends(get_db),
) -> AnalyticsSummary:
    """
    The site's traffic over the last `days` days, known people split out.

    Args:
        days: How many days back, today included.
        tz_offset_min: The admin's javascript getTimezoneOffset() (UTC minus local, in
            minutes, so 480 for PST), for which day each view falls on.
        db: Database session.

    Returns:
        AnalyticsSummary: The numbers for the admin tab.
    """
    now = utc_now()
    utc_offset = timedelta(minutes=-tz_offset_min)
    views = db.query(PageView).filter(PageView.viewed_at >= range_start(days, now, utc_offset)).all()
    named_views = db.query(PageView).filter(or_(PageView.login.is_not(None), PageView.nickname.is_not(None))).all()
    return summarize(views, visitor_names(named_views), days, now, utc_offset)
