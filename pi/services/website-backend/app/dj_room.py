"""
Who's in each of the opium den's live rooms right now, kept in memory.

Every dj on air has their own room (app/dj_stream.py's LiveStream holds it as `people`),
and a room's only open while its stream's live. Each browser is keyed by its hashed owner
key (the secret key the chat uses, see routers/dj_chat.py), which is also its listener
id. It comes in with its chat name and look, either from the room's page (a check-in) or
from its stream starting (the /dj/live relay checks it in from the name and look on the
stream's url). It stays in as long as either its page keeps checking in or its stream
keeps playing: the relay touches it every few seconds while the audio flows, so someone
listening with their phone locked or on another page is still in. Anyone heard from
neither way for PRESENCE_TIMEOUT_S has stepped out. Someone who stepped out is remembered
for FORGET_AFTER_S, so their stream starting up again (play on the lock screen, say)
brings them back as they were. A room empties when its set ends, and a backend restart
empties them all too (everyone reappears on their next check-in or stream touch).

Each person has an avatar number, unique in the room. Numbers below ROOM_CHARACTER_COUNT
are the site's dancing characters: someone can ask for a free one, or gets the lowest
free one. Someone standing in as their own photo gets a number from ROOM_CHARACTER_COUNT
up instead, so they don't use up a character. Each stay is also saved as a visit
(models.DjRoomVisit) by the router, so a set's page can show who was there; this module
just remembers which visit row each person's on.
"""

import hashlib
import time
from dataclasses import dataclass

from app.schemas import DJ_ROOM_CHARACTER_COUNT

# a browser checks in (or its stream touches it) about every 15 s, so this allows a missed one or two
PRESENCE_TIMEOUT_S = 40.0
# how long someone who stepped out is remembered, so their stream can bring them back.
# a pause longer than this means going back through the room's way in
FORGET_AFTER_S = 3600.0
# most people the room holds at once, which keeps memory bounded if someone scripts check-ins
MAX_ROOM_PEOPLE = 100
# how many characters there are to pick from: the site's six dancers, plain then inverted
# (CHARACTERS in website/components/opium-den/roomCharacters.ts). keep the two in step
ROOM_CHARACTER_COUNT = DJ_ROOM_CHARACTER_COUNT


class RoomNameTakenError(Exception):
    """Someone else in the room is already using the name."""


class RoomLookTakenError(Exception):
    """Someone else in the room is already the character asked for."""


class RoomFullError(Exception):
    """The room's at MAX_ROOM_PEOPLE."""


class UnknownListenerError(Exception):
    """A stream asked to keep someone in the room who never came in, or was forgotten."""


@dataclass
class RoomPerson:
    """
    One person in the room.

    Attributes:
        key: Their hashed owner key.
        nickname: Their chat name, as they typed it.
        avatar: Their number, unique in the room. Under ROOM_CHARACTER_COUNT it's their character.
        photo_id: The photo they're standing in as, or None for a character.
        joined_seq: Order they came in, for listing the room in arrival order.
        last_seen: time.monotonic() of their latest check-in or stream touch.
        visit_id: The dj_room_visits row for this stay as they are now, None until the router saves it.
        left: They said they were leaving (POST /dj/room/leave), so they're out before timing out.
    """
    key: str
    nickname: str
    avatar: int
    photo_id: int | None
    joined_seq: int
    last_seen: float
    visit_id: int | None = None
    left: bool = False

    def is_here(self, now: float) -> bool:
        """
        Whether they're in the room right now, rather than stepped out.

        Args:
            now: time.monotonic() now.

        Returns:
            bool: They haven't left and were heard from within PRESENCE_TIMEOUT_S.
        """
        return not self.left and now - self.last_seen <= PRESENCE_TIMEOUT_S


@dataclass
class CheckIn:
    """
    What a check-in did.

    Attributes:
        person: The person, as they are now.
        new_visit: They just came in, or changed their name or look, so they need a new visit row.
    """
    person: RoomPerson
    new_visit: bool


def hash_key(owner_key: str) -> str:
    """
    Hashes a browser's owner key, so the room never holds a usable key.

    Args:
        owner_key: The browser's secret key.

    Returns:
        str: sha256 hex digest.
    """
    return hashlib.sha256(owner_key.encode()).hexdigest()


class LiveRoom:
    """The people in one live room, and those who stepped out a little while ago, by hashed owner key."""

    def __init__(self) -> None:
        """Starts empty."""
        self._people: dict[str, RoomPerson] = {}
        self._next_seq = 0

    def _sweep(self, now: float) -> None:
        """
        Forgets everyone who stepped out more than FORGET_AFTER_S ago. Their visit rows
        already end at their last check-in, so there's nothing to save.

        Args:
            now: time.monotonic() now.
        """
        gone = [key for key, person in self._people.items() if now - person.last_seen > FORGET_AFTER_S]
        for key in gone:
            del self._people[key]

    def _others_here(self, key: str, now: float) -> list[RoomPerson]:
        """
        Everyone in the room right now but this person.

        Args:
            key: The hashed key to leave out.
            now: time.monotonic() now.

        Returns:
            list[RoomPerson]: The others.
        """
        return [person for other_key, person in self._people.items() if other_key != key and person.is_here(now)]

    def _free_avatar(self, key: str, now: float, start: int, wanted: int | None = None) -> int:
        """
        A number nobody else in the room has: the one wanted if it's free and in the
        right range, otherwise the lowest from start up.

        Args:
            key: The hashed key of whoever's asking (their own number counts as free).
            now: time.monotonic() now.
            start: Where the range starts: 0 for a character, ROOM_CHARACTER_COUNT for a photo.
            wanted: A number to keep if it's still free, like the one they had before.

        Returns:
            int: The number.
        """
        taken = {person.avatar for person in self._others_here(key, now)}
        in_range = wanted is not None and (wanted >= ROOM_CHARACTER_COUNT) == (start >= ROOM_CHARACTER_COUNT)
        if in_range and wanted not in taken:
            return wanted
        avatar = start
        while avatar in taken:
            avatar += 1
        return avatar

    def _pick_avatar(self, key: str, now: float, current: RoomPerson | None, avatar: int | None, photo_id: int | None) -> int:
        """
        Works out someone's number from what they asked for: their photo's, the character
        they picked, or (asking for nothing) whatever they had if it's still free, or the
        lowest free one.

        Args:
            key: Their hashed key.
            now: time.monotonic() now.
            current: Them as the room remembers them (in or stepped out), or None if they're new.
            avatar: The character they asked for, or None.
            photo_id: The photo they're coming in as, or None.

        Returns:
            int: Their number.

        Raises:
            RoomLookTakenError: Someone else is the character they asked for.
        """
        had = current.avatar if current is not None else None
        if photo_id is not None:
            return self._free_avatar(key, now, ROOM_CHARACTER_COUNT, had)
        if avatar is not None:
            if any(person.avatar == avatar for person in self._others_here(key, now)):
                raise RoomLookTakenError(avatar)
            return avatar
        start = ROOM_CHARACTER_COUNT if current is not None and current.photo_id is not None else 0
        return self._free_avatar(key, now, start, had)

    def _bring_back(self, person: RoomPerson, now: float) -> None:
        """
        Marks someone as in the room again after stepping out: they come back at the end
        of the arrival order, like anyone coming in.

        Args:
            person: Them.
            now: time.monotonic() now.
        """
        person.left = False
        person.last_seen = now
        person.joined_seq = self._next_seq
        self._next_seq += 1

    def check_in(self, nickname: str, key: str, avatar: int | None = None, photo_id: int | None = None) -> CheckIn:
        """
        Puts this browser in the room under this name and look, or keeps it there. A
        changed name or look keeps their place but starts a new visit, so the replay shows
        the change from then. Coming back after stepping out is a new visit too.

        Args:
            nickname: The chat name, already trimmed.
            key: The browser's hashed owner key (hash_key), which is also its listener id.
            avatar: A character asked for (0 to ROOM_CHARACTER_COUNT - 1), or None.
            photo_id: A photo to stand in as (the caller checks it's theirs), or None. Wins over avatar.

        Returns:
            CheckIn: The person, and whether they need a new visit row.

        Raises:
            RoomNameTakenError: Another browser in the room has the name (ignoring case).
            RoomLookTakenError: Another browser in the room is the character asked for.
            RoomFullError: The room's full and this browser isn't in it yet.
        """
        now = time.monotonic()
        self._sweep(now)
        name_key = nickname.lower()
        if any(person.nickname.lower() == name_key for person in self._others_here(key, now)):
            raise RoomNameTakenError(nickname)
        current = self._people.get(key)
        coming_in = current is None or not current.is_here(now)
        if coming_in and self.head_count(now) >= MAX_ROOM_PEOPLE:
            raise RoomFullError()
        picked = self._pick_avatar(key, now, current, avatar, photo_id)
        if current is not None:
            # asking for nothing keeps a photo, the same as it keeps a character
            next_photo = photo_id if photo_id is not None or avatar is not None else current.photo_id
            changed = (current.nickname, current.avatar, current.photo_id) != (nickname, picked, next_photo)
            if coming_in:
                self._bring_back(current, now)
            current.nickname, current.avatar, current.photo_id, current.last_seen = nickname, picked, next_photo, now
            return CheckIn(person=current, new_visit=changed or coming_in)
        person = RoomPerson(key=key, nickname=nickname, avatar=picked, photo_id=photo_id, joined_seq=self._next_seq, last_seen=now)
        self._people[key] = person
        self._next_seq += 1
        return CheckIn(person=person, new_visit=True)

    def touch(self, listener_id: str) -> CheckIn:
        """
        Keeps someone in the room because their stream is playing (the /dj/live relay
        calls this every few seconds while it sends them audio), bringing them back as
        they were if they'd stepped out. Their character comes back too if it's still
        free, otherwise they get the lowest free one.

        Args:
            listener_id: Their listener id, which is their hashed owner key.

        Returns:
            CheckIn: The person, and whether they need a new visit row (they'd stepped out).

        Raises:
            UnknownListenerError: Nobody with this id came in this set, or it was too long ago.
            RoomFullError: They'd stepped out and the room's filled up since.
        """
        now = time.monotonic()
        self._sweep(now)
        person = self._people.get(listener_id)
        if person is None:
            raise UnknownListenerError(listener_id)
        if person.is_here(now):
            person.last_seen = now
            return CheckIn(person=person, new_visit=False)
        if self.head_count(now) >= MAX_ROOM_PEOPLE:
            raise RoomFullError()
        start = ROOM_CHARACTER_COUNT if person.photo_id is not None else 0
        person.avatar = self._free_avatar(listener_id, now, start, person.avatar)
        self._bring_back(person, now)
        return CheckIn(person=person, new_visit=True)

    def drop_photo(self, photo_id: int) -> None:
        """
        Takes a removed photo off whoever's standing in as it. They stay in the room; their
        next check-in still asks for it and gets turned away, so they pick something else.

        Args:
            photo_id: The photo.
        """
        for person in self._people.values():
            if person.photo_id == photo_id:
                person.photo_id = None

    def leave(self, key: str) -> RoomPerson | None:
        """
        Takes this browser out of the room right away. It's still remembered, so if its
        stream's somehow still playing, that brings it back.

        Args:
            key: The browser's hashed owner key (hash_key).

        Returns:
            RoomPerson | None: Who left, or None if they weren't in.
        """
        person = self._people.get(key)
        if person is None or not person.is_here(time.monotonic()):
            return None
        person.left = True
        return person

    def kick(self, key: str) -> None:
        """
        Takes someone out and forgets them, so their stream can't bring them back.

        Args:
            key: Their hashed owner key.
        """
        self._people.pop(key, None)

    def clear(self) -> None:
        """Empties the room, for when the set ends."""
        self._people.clear()

    def head_count(self, now: float) -> int:
        """
        How many are in the room right now.

        Args:
            now: time.monotonic() now.

        Returns:
            int: The count, not counting anyone who stepped out.
        """
        return sum(1 for person in self._people.values() if person.is_here(now))

    def people(self) -> list[RoomPerson]:
        """
        Everyone in the room right now, in the order they came in.

        Returns:
            list[RoomPerson]: The people.
        """
        now = time.monotonic()
        self._sweep(now)
        here = [person for person in self._people.values() if person.is_here(now)]
        return sorted(here, key=lambda person: person.joined_seq)
