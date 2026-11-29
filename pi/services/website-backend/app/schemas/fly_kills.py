"""Fly kill schemas."""

from typing import Literal, get_args

from pydantic import BaseModel

# Fly Kill Schemas

# everyone in the house, in the order the page shows them
FlyKiller = Literal["jude", "dax", "tyler", "joel"]


FLY_KILLERS: tuple[str, ...] = get_args(FlyKiller)


class FlyKillerCount(BaseModel):
    """One person's fly kills."""
    killer: FlyKiller
    kills: int


class FlyKillTally(BaseModel):
    """Everyone's fly kills, in FLY_KILLERS order, plus the size of the pile."""
    killers: list[FlyKillerCount]
    total: int
