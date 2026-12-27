"""
SQLAlchemy database models.

Defines database schema for users, page views for the site's analytics, Public Square posts/comments/votes,
galleries, photos, recipes, kiln readings, firings and their notes and photos,
the house fly kill count, dental record share links, recorded dj sets and their cover images, guest djs (their logins,
photos and sets), the live room chat and who holds each chat name this session, and who
wants an email when the stream goes live, and the music library.
"""

from app.models.analytics import (
    PageView,
)
from app.models.den import (
    DenMember,
    DenPushDevice,
    DenPushFollow,
    DjBan,
    DjReport,
)
from app.models.dental import (
    DentalShareLink,
)
from app.models.dj import (
    DjChatMessage,
    DjChatName,
    DjGuest,
    DjGuestPhoto,
    DjRoomPhoto,
    DjRoomVisit,
    DjRoomVisitPhoto,
    DjSet,
    DjSetCoDj,
    DjSetGuest,
    DjSetImage,
)
from app.models.dj_alerts import (
    DjAlertFollow,
    DjAlertSubscriber,
)
from app.models.events import (
    EventRsvp,
)
from app.models.fly_kills import (
    FlyKill,
)
from app.models.gallery import (
    Gallery,
    GalleryPhoto,
)
from app.models.kiln import (
    KilnEditor,
    KilnFiring,
    KilnNote,
    KilnPhoto,
    KilnReading,
)
from app.models.music import (
    MusicDownload,
    MusicMember,
    MusicPlaylist,
    MusicPlaylistSong,
    MusicSong,
    MusicTag,
    music_song_tags,
)
from app.models.public_square import (
    Comment,
    CommentVote,
    Post,
    PostVote,
)
from app.models.recipes import (
    Recipe,
    RecipePhoto,
    Tag,
    recipe_tags,
)
from app.models.users import (
    User,
)
from app.models.videos import (
    Video,
)

__all__ = [
    "Comment",
    "CommentVote",
    "DenMember",
    "DenPushDevice",
    "DenPushFollow",
    "DentalShareLink",
    "DjAlertFollow",
    "DjAlertSubscriber",
    "DjBan",
    "DjChatMessage",
    "DjChatName",
    "DjGuest",
    "DjGuestPhoto",
    "DjReport",
    "DjRoomPhoto",
    "DjRoomVisit",
    "DjRoomVisitPhoto",
    "DjSet",
    "DjSetCoDj",
    "DjSetGuest",
    "DjSetImage",
    "EventRsvp",
    "FlyKill",
    "Gallery",
    "GalleryPhoto",
    "KilnEditor",
    "KilnFiring",
    "KilnNote",
    "KilnPhoto",
    "KilnReading",
    "MusicDownload",
    "MusicMember",
    "MusicPlaylist",
    "MusicPlaylistSong",
    "MusicSong",
    "MusicTag",
    "PageView",
    "Post",
    "PostVote",
    "Recipe",
    "RecipePhoto",
    "Tag",
    "User",
    "Video",
    "music_song_tags",
    "recipe_tags",
]
