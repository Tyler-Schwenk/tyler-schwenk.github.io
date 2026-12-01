"""DJ live alert model: who wants an email when the stream goes live."""

from app.database import Base
from app.schemas import (
    MAX_EMAIL_LENGTH,
)
from sqlalchemy import (
    Column,
    DateTime,
    Integer,
    String,
)


class DjAlertSubscriber(Base):
    """
    DjAlertSubscriber model: someone who wants an email when the dj stream goes live.

    Signing up adds the row straight away, no confirmation email; the DJ admin page lists
    everyone so the admin can take off anyone who shouldn't be there. Each alert is sent
    by hand (routers/dj_alerts.py), nothing goes out automatically. Unsubscribing deletes
    the row. Times are naive UTC.

    Attributes:
        id: Unique identifier
        email: The address, lowercased
        token: Random secret in the unsubscribe links
        created_at: When they signed up
    """
    __tablename__ = "dj_alert_subscribers"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(MAX_EMAIL_LENGTH), unique=True, index=True, nullable=False)
    token = Column(String(64), unique=True, index=True, nullable=False)
    created_at = Column(DateTime, nullable=False)
