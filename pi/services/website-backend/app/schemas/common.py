"""Schemas shared across features: the admin user, health check and the mallard count."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


# User Schemas
class UserRead(BaseModel):
    """User data returned in API responses."""
    id: int
    email: str
    username: str | None = None
    is_active: bool
    is_verified: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Health Check Schema
class HealthCheck(BaseModel):
    """Health check response schema."""
    status: str
    version: str
    timestamp: datetime


# Mallard Count Schemas
class MallardCelebration(BaseModel):
    """
    The count went up: the display ticks from from_count to to_count, one step per quack,
    quack i at start_ms + i * quack_interval_ms (epoch ms, the backend's clock), and shows
    the mallards until end_ms. Bigger jumps than `quacks` step more than one per quack.
    """
    id: int
    from_count: int
    to_count: int
    quacks: int
    start_ms: int
    quack_interval_ms: int
    end_ms: int


class MallardCount(BaseModel):
    """
    The latest mallard count, as the backend last polled it from the external counter, and
    the current (or last) celebration. version changes whenever either does; now_ms is the
    backend's clock, to line the celebration up against.
    """
    version: int
    now_ms: int
    count: int | None
    celebration: MallardCelebration | None
