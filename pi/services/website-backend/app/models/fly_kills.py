"""Fly kill model: the house fly kill count."""

from app.database import Base
from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    String,
)
from sqlalchemy.sql import func


class FlyKill(Base):
    """
    FlyKill model: one fly someone in the house killed.

    A person's count is how many rows they have, and taking one back deletes their
    newest row, so the table doubles as a log of when each fly went down.

    Attributes:
        id: Unique identifier
        killer: Who got it, one of FLY_KILLERS in app/schemas/fly_kills.py
        killed_at: When it was logged
    """
    __tablename__ = "fly_kills"

    id = Column(Integer, primary_key=True, index=True)
    killer = Column(String(32), nullable=False, index=True)
    killed_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
