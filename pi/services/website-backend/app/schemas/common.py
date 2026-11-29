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


# Mallard Count Schema
class MallardCount(BaseModel):
    """Current mallard count, proxied from the external counter API."""
    count: int
