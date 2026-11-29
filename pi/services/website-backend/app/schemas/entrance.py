"""Entrance song schemas."""


from pydantic import BaseModel


class EntranceStatus(BaseModel):
    """Where the entrance song is. All times are ms from the start of the song."""
    playing: bool
    position_ms: int
    drop_at_ms: int
    duration_ms: int
