"""DJ live alert models: who wants an email when the stream goes live, and for which djs."""

from app.database import Base
from app.schemas import (
    MAX_EMAIL_LENGTH,
)
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import relationship


class DjAlertSubscriber(Base):
    """
    DjAlertSubscriber model: someone who wants an email when the dj stream goes live.

    Signing up adds the row straight away, no confirmation email; the DJ admin page lists
    everyone so the admin can take off anyone who shouldn't be there. Each alert is sent
    by hand (routers/dj_alerts.py), nothing goes out automatically. Someone's either on
    for every dj (all_djs, the default) or only the djs they follow (follows); an alert
    goes to everyone on for all, plus whoever follows the dj it's about. Unsubscribing
    deletes the row, follows and all. Times are naive UTC.

    Attributes:
        id: Unique identifier
        email: The address, lowercased
        token: Random secret in the unsubscribe links
        all_djs: On for every dj. Off means only the djs in follows
        created_at: When they signed up
        follows: The djs they're on for (DjAlertFollow), when not all of them
    """
    __tablename__ = "dj_alert_subscribers"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(MAX_EMAIL_LENGTH), unique=True, index=True, nullable=False)
    token = Column(String(64), unique=True, index=True, nullable=False)
    all_djs = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, nullable=False)

    follows = relationship("DjAlertFollow", cascade="all, delete-orphan")

    @property
    def followed_dj_ids(self) -> list[int]:
        """the ids of the djs they follow, for the admin's list."""
        return [follow.guest_id for follow in self.follows]


class DjAlertFollow(Base):
    """
    DjAlertFollow model: a subscriber who only wants alerts for some djs, following one.
    Its own table rather than a column, since someone can follow several.

    Attributes:
        subscriber_id: The subscriber
        guest_id: The dj they follow (a dj_guests row)
    """
    __tablename__ = "dj_alert_follows"

    subscriber_id = Column(Integer, ForeignKey("dj_alert_subscribers.id"), primary_key=True)
    guest_id = Column(Integer, ForeignKey("dj_guests.id"), primary_key=True, index=True)
