"""
Mallard router -- the mallard count, and when it last went up.

The backend polls the count itself (app/mallard.py), since the real source,
api.traderoutes.cards, doesn't send CORS headers, so browsers can't read it. This hands
out the latest count and the current celebration, and long-polls for changes so the
display can take over the moment a mallard's counted.
"""

from app.mallard import watcher
from app.rate_limit import limiter
from app.schemas import MallardCount
from fastapi import APIRouter, HTTPException, Query, Request, status

router = APIRouter(prefix="/mallard-count", tags=["Mallard"])

# both kiosk screens and anyone on /console hold one long-poll each, re-asked at most
# every 25 s; this leaves plenty of headroom
PUBLIC_READ_RATE_LIMIT = "60/minute"


@router.get("", response_model=MallardCount)
@limiter.limit(PUBLIC_READ_RATE_LIMIT)
async def get_mallard_count(request: Request, after: int | None = Query(default=None)) -> dict:
    """
    The latest mallard count and celebration.

    Args:
        request: Incoming request, used by the rate limiter.
        after: The version the caller already has. With it, waits (up to 25 s) for a newer
            one; without it, answers straight away.

    Returns:
        dict: The count, the current or last celebration, and the version (MallardCount).

    Raises:
        HTTPException: 502 if asked straight away before the counter's ever been reached.
    """
    if after is not None:
        return await watcher.wait_for_change(after)
    state = watcher.state()
    if state["count"] is None:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="haven't been able to read the mallard count yet. try again shortly.",
        )
    return state
