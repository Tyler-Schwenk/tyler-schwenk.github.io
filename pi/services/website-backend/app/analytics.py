"""
Site analytics: cleaning up a page view as it comes in, and summing them up for the
admin tab (see pi/docs/services/analytics.md).

Known visitors (any browser that's ever sent a login or a den chat name) are split out
of the public numbers, so Tyler, Jude and friends browsing the site don't count as traffic.
"""

import re
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from urllib.parse import urlparse

from app.models import PageView
from app.schemas import AnalyticsCount, AnalyticsDay, AnalyticsPerson, AnalyticsSummary

# headless browsers and crawlers that run js; the beacon needs js so most bots never send one
BOT_USER_AGENT_PATTERN = re.compile(r"bot|crawl|spider|slurp|headless|lighthouse|preview", re.IGNORECASE)
MOBILE_USER_AGENT_PATTERN = re.compile(r"mobi|android|iphone|ipad", re.IGNORECASE)
# links from our own sites aren't referrers
OWN_HOSTS = {
    "tyler-schwenk.com",
    "www.tyler-schwenk.com",
    "opiumden.live",
    "www.opiumden.live",
    "tyler-schwenk.github.io",
    "localhost",
}
# cloudflare's codes for unknown and tor
UNKNOWN_COUNTRIES = {"XX", "T1"}
# how many rows each list on the tab gets
TOP_PAGES_LIMIT = 50
TOP_LIST_LIMIT = 20
PERSON_TOP_PATHS_LIMIT = 3
MOBILE_KEY = "phone"
DESKTOP_KEY = "computer"


def is_bot(user_agent: str) -> bool:
    """True when the user agent looks like a crawler or headless browser."""
    return not user_agent or BOT_USER_AGENT_PATTERN.search(user_agent) is not None


def is_mobile(user_agent: str) -> bool:
    """True when the user agent looks like a phone or tablet."""
    return MOBILE_USER_AGENT_PATTERN.search(user_agent) is not None


def clean_path(path: str) -> str:
    """
    The page a path names: no query string or hash (share links and reset tokens live
    there), and no trailing slash, so /kiln and /kiln/ count together.
    """
    bare = path.split("?", 1)[0].split("#", 1)[0]
    return bare.rstrip("/") or "/"


def referrer_host(referrer: str | None) -> str | None:
    """
    The other site a visitor came from.

    Returns:
        str | None: Its host without www., or None for no referrer or the site itself.
    """
    if not referrer:
        return None
    host = (urlparse(referrer).hostname or "").lower()
    if not host or host in OWN_HOSTS:
        return None
    return host.removeprefix("www.")


def clean_country(code: str | None) -> str | None:
    """Cloudflare's country code, or None when it didn't know."""
    if not code or len(code) != 2 or code.upper() in UNKNOWN_COUNTRIES:
        return None
    return code.upper()


def visitor_names(named_views: list[PageView]) -> dict[str, str]:
    """
    The name each known browser goes by: its newest login, else its newest chat name.

    Args:
        named_views: Views with a login or a nickname, any order.

    Returns:
        dict[str, str]: visitor id to name.
    """
    logins: dict[str, tuple[datetime, str]] = {}
    nicknames: dict[str, tuple[datetime, str]] = {}
    for view in named_views:
        for found, name in ((logins, view.login), (nicknames, view.nickname)):
            if name and (view.visitor_id not in found or found[view.visitor_id][0] < view.viewed_at):
                found[view.visitor_id] = (view.viewed_at, name)
    names = {visitor: name for visitor, (_, name) in nicknames.items()}
    names.update({visitor: name for visitor, (_, name) in logins.items()})
    return names


def _counts(views: list[PageView], key_of, limit: int) -> list[AnalyticsCount]:
    """Views and distinct visitors per key, most viewed first, skipping views whose key is None."""
    view_counts: Counter[str] = Counter()
    visitors: defaultdict[str, set[str]] = defaultdict(set)
    for view in views:
        key = key_of(view)
        if key is None:
            continue
        view_counts[key] += 1
        visitors[key].add(view.visitor_id)
    ranked = sorted(view_counts, key=lambda key: (-view_counts[key], key))[:limit]
    return [AnalyticsCount(key=key, views=view_counts[key], visitors=len(visitors[key])) for key in ranked]


def _daily(views: list[PageView], first_day: date, days: int, utc_offset: timedelta) -> list[AnalyticsDay]:
    """Views and visitors for every day in the range, zeros included, oldest first."""
    view_counts: Counter[date] = Counter()
    visitors: defaultdict[date, set[str]] = defaultdict(set)
    for view in views:
        day = (view.viewed_at + utc_offset).date()
        view_counts[day] += 1
        visitors[day].add(view.visitor_id)
    every_day = (first_day + timedelta(days=offset) for offset in range(days))
    return [AnalyticsDay(day=day, views=view_counts[day], visitors=len(visitors[day])) for day in every_day]


def _people(views: list[PageView], names: dict[str, str]) -> list[AnalyticsPerson]:
    """Each known name's traffic, most recently seen first. One name can be several devices."""
    by_name: defaultdict[str, list[PageView]] = defaultdict(list)
    for view in views:
        by_name[names[view.visitor_id]].append(view)
    people = []
    for name, own_views in by_name.items():
        newest = max(own_views, key=lambda view: view.viewed_at)
        top_paths = Counter(view.path for view in own_views).most_common(PERSON_TOP_PATHS_LIMIT)
        people.append(
            AnalyticsPerson(
                name=name,
                views=len(own_views),
                devices=len({view.visitor_id for view in own_views}),
                last_seen=newest.viewed_at,
                last_path=newest.path,
                top_paths=[path for path, _ in top_paths],
            )
        )
    return sorted(people, key=lambda person: person.last_seen, reverse=True)


def first_day(days: int, now: datetime, utc_offset: timedelta) -> date:
    """The admin's local date the range starts on: `days` days ending today."""
    return (now + utc_offset).date() - timedelta(days=days - 1)


def range_start(days: int, now: datetime, utc_offset: timedelta) -> datetime:
    """Naive UTC time of local midnight on the range's first day, for the query."""
    return datetime.combine(first_day(days, now, utc_offset), time()) - utc_offset


def summarize(
    views: list[PageView], names: dict[str, str], days: int, now: datetime, utc_offset: timedelta
) -> AnalyticsSummary:
    """
    Sums up a range of page views for the admin tab.

    Args:
        views: Every view in the range.
        names: Known browsers (visitor_names), from all time, not just the range.
        days: How many days the range covers, ending today.
        now: Naive UTC now.
        utc_offset: The admin's local time minus UTC, for which day a view falls on.

    Returns:
        AnalyticsSummary: Public traffic, plus the known people on their own.
    """
    public = [view for view in views if view.visitor_id not in names]
    known = [view for view in views if view.visitor_id in names]
    return AnalyticsSummary(
        days=days,
        views=len(public),
        visitors=len({view.visitor_id for view in public}),
        daily=_daily(public, first_day(days, now, utc_offset), days, utc_offset),
        pages=_counts(public, lambda view: view.path, TOP_PAGES_LIMIT),
        referrers=_counts(public, lambda view: view.referrer_host, TOP_LIST_LIMIT),
        countries=_counts(public, lambda view: view.country, TOP_LIST_LIMIT),
        devices=_counts(public, lambda view: MOBILE_KEY if view.is_mobile else DESKTOP_KEY, TOP_LIST_LIMIT),
        people=_people(known, names),
    )
