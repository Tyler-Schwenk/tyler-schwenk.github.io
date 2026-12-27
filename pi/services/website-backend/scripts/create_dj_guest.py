"""Creates a guest dj login by hand, resets its password, sets its stream password, or turns it off or on.

Guest djs normally ask to join from the site and get approved from the DJ admin
page, which also resets forgotten passwords and turns logins off. This is for doing it from
the Pi instead, and for setting a stream password by hand. Run it from inside the container:

    docker exec -it website-backend-api python scripts/create_dj_guest.py --username tommy --name Tracepoint --mount tracepoint

A new login is approved straight away and gets a random stream password, which it prints
(their booth shows it too). It asks for the login password, so it never ends up in shell
history. Running it again for the same username sets a new login password, and a new
name or mount if given.

--stream-password asks for a stream password to use instead of a random one (hex, at
least 32 characters), for moving a guest over without changing their butt settings.
--disable turns the login off and stops their mount connecting or counting as live;
--enable turns it back on. Neither asks for a password.

--admin makes Tyler's own dj profile, linked to the admin account, so he's a dj like
everyone else: his admin login opens his booth, and /live (his butt's mount, with
icecast's own password) counts as his. --username is his handle (his page's address).
It has no dj login or stream password of its own. It also claims every set with no dj
(his, from before he had a profile). Running it again just claims any new ones.

    docker exec -it website-backend-api python scripts/create_dj_guest.py --admin --username tyler --name Tyler
"""

import argparse
import getpass
import os
import re
import secrets
import sys
from datetime import UTC, datetime

# make app importable when run from the project root
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.config import settings
from app.database import SessionLocal, init_db
from app.den_members import set_password
from app.models import DjGuest, DjSet, DjSetGuest, User
from app.routers.auth import hash_password
from app.routers.dj_guests import check_handle_free, new_stream_password
from app.schemas import MAX_DJ_GUEST_NAME_LENGTH, MIN_DJ_GUEST_PASSWORD_LENGTH, check_handle
from fastapi import HTTPException
from sqlalchemy.orm import Session

# what a stream password set by hand has to look like: hex, so butt and icecast take it
# as is, and as long as the ones the backend makes
STREAM_PASSWORD_PATTERN = re.compile(r"^[0-9a-fA-F]{32,128}$")
# the admin's dj profile has no dj login: its password is random and thrown away, so it's
# only ever reached through the admin login
UNUSABLE_PASSWORD_BYTES = 32


def read_password() -> str:
    """
    Asks for the new login password twice, without echoing it.

    Returns:
        str: The password.

    Raises:
        SystemExit: If the two don't match or it's too short.
    """
    password = getpass.getpass("new password: ")
    if len(password) < MIN_DJ_GUEST_PASSWORD_LENGTH:
        sys.exit(f"password's too short -- use at least {MIN_DJ_GUEST_PASSWORD_LENGTH} characters")
    if getpass.getpass("same again: ") != password:
        sys.exit("passwords didn't match -- run it again")
    return password


def read_stream_password() -> str:
    """
    Asks for a stream password, without echoing it.

    Returns:
        str: The stream password.

    Raises:
        SystemExit: If it isn't 32 to 128 hex characters.
    """
    password = getpass.getpass("stream password: ").strip()
    if not STREAM_PASSWORD_PATTERN.match(password):
        sys.exit("a stream password has to be 32 to 128 hex characters -- like one from openssl rand -hex 16")
    return password


def check_mount(mount: str) -> str:
    """
    Makes sure a mount name will work as a handle and isn't Tyler's.

    Args:
        mount: The mount, with or without its leading slash.

    Returns:
        str: The mount without the slash, like "tracepoint".

    Raises:
        SystemExit: If it has characters a handle can't, or it's Tyler's mount.
    """
    try:
        mount = check_handle(mount.strip().lstrip("/"))
    except ValueError as err:
        sys.exit(f"mount {mount!r}: {err} -- pick another")
    if f"/{mount}" == settings.DJ_STREAM_MOUNT:
        sys.exit(f"{mount!r} is Tyler's own mount -- pick another for the guest")
    return mount


def check_name(name: str) -> str:
    """
    Makes sure a display name fits.

    Args:
        name: What the site calls them.

    Returns:
        str: The name, on one line and trimmed.

    Raises:
        SystemExit: If it's blank or too long.
    """
    name = " ".join(name.split())
    if not name or len(name) > MAX_DJ_GUEST_NAME_LENGTH:
        sys.exit(f"the name has to be 1 to {MAX_DJ_GUEST_NAME_LENGTH} characters")
    return name


def find_guest(db: Session, username: str) -> DjGuest:
    """
    Looks a login up, or stops.

    Args:
        db: Database session.
        username: Their login.

    Returns:
        DjGuest: The guest.

    Raises:
        SystemExit: If there's no such login.
    """
    guest = db.query(DjGuest).filter(DjGuest.username == username).first()
    if guest is None:
        sys.exit(f"no guest dj called {username} -- check the username")
    return guest


def set_active(username: str, active: bool) -> None:
    """
    Turns a login off or back on. Turning on a waiting request approves it too.

    Args:
        username: Their login.
        active: True to turn it on, False to turn it off.

    Raises:
        SystemExit: If there's no such login.
    """
    with SessionLocal() as db:
        guest = find_guest(db, username)
        guest.is_active = active
        if active and guest.approved_at is None:
            guest.approved_at = datetime.now(UTC).replace(tzinfo=None)
            guest.stream_password = guest.stream_password or new_stream_password()
        db.commit()
    print(f"guest dj {username} is {'on' if active else 'off'}")


def set_stream_password(username: str, stream_password: str) -> None:
    """
    Gives a login the stream password typed in.

    Args:
        username: Their login.
        stream_password: The stream password, checked already.

    Raises:
        SystemExit: If there's no such login.
    """
    with SessionLocal() as db:
        guest = find_guest(db, username)
        guest.stream_password = stream_password
        db.commit()
    print(f"guest dj {username} has the new stream password")


def set_dj_guest(username: str, password: str, name: str | None, mount: str | None) -> None:
    """
    Creates an approved login, or sets a new password (and name or mount) on an existing one.

    Usernames are stored lowercase, matching how the login endpoint looks them up.

    Args:
        username: What they'll log in with.
        password: Plain-text password. Only its bcrypt hash is stored.
        name: What the site calls them; needed for a new login.
        mount: Their icecast mount (and handle); needed for a new login.

    Raises:
        SystemExit: If a new login is missing its name or mount, or the mount's someone else's.
    """
    hashed = hash_password(password)
    with SessionLocal() as db:
        if mount is not None:
            holder = db.query(DjGuest).filter(DjGuest.mount == mount, DjGuest.username != username).first()
            if holder is not None:
                sys.exit(f"mount {mount!r} is already {holder.username}'s -- pick another")
        guest = db.query(DjGuest).filter(DjGuest.username == username).first()
        if guest is None:
            if name is None or mount is None:
                sys.exit("a new guest dj needs --name and --mount")
            stream_password = new_stream_password()
            db.add(
                DjGuest(
                    username=username,
                    hashed_password=hashed,
                    name=name,
                    mount=mount,
                    stream_password=stream_password,
                    approved_at=datetime.now(UTC).replace(tzinfo=None),
                )
            )
            print(f"guest dj created: {username} ({name}), streaming to /{mount} with stream password {stream_password}")
        else:
            set_password(guest.member, guest, password)
            guest.name = name or guest.name
            guest.mount = mount or guest.mount
            print(f"guest dj already existed, password reset: {username} ({guest.name}, /{guest.mount})")
        db.commit()


def claim_unattributed_sets(db: Session, dj: DjGuest) -> int:
    """
    Credits every set with no dj to a dj profile.

    Args:
        db: Database session.
        dj: Who to credit them to.

    Returns:
        int: How many sets were claimed.
    """
    unattributed = db.query(DjSet).outerjoin(DjSetGuest, DjSetGuest.set_id == DjSet.id).filter(DjSetGuest.set_id.is_(None)).all()
    for dj_set in unattributed:
        dj_set.guest_link = DjSetGuest(guest_id=dj.id)
    return len(unattributed)


def find_admin(db: Session) -> User:
    """
    The admin account (there's only ever one).

    Args:
        db: Database session.

    Returns:
        User: The admin.

    Raises:
        SystemExit: If there isn't exactly one.
    """
    admins = db.query(User).filter(User.is_superuser.is_(True)).all()
    if len(admins) != 1:
        sys.exit(f"expected one admin account, found {len(admins)} -- make it first, or check the users table")
    return admins[0]


def set_admin_dj(handle: str, name: str | None) -> None:
    """
    Makes Tyler's own dj profile, linked to the admin account, and claims every set with
    no dj. Already there, it just claims any new ones (and takes a new name if given).

    Args:
        handle: His handle, checked already: his page's address. Never a mount he streams to.
        name: What the site calls him; needed the first time.

    Raises:
        SystemExit: If the profile's new and has no name, or the handle's taken.
    """
    with SessionLocal() as db:
        admin = find_admin(db)
        dj = db.query(DjGuest).filter(DjGuest.user_id == admin.id).first()
        if dj is None:
            if name is None:
                sys.exit("the admin's dj profile needs --name the first time")
            try:
                check_handle_free(db, handle)
            except HTTPException as err:
                sys.exit(str(err.detail))
            dj = DjGuest(
                username=handle,
                mount=handle,
                hashed_password=hash_password(secrets.token_urlsafe(UNUSABLE_PASSWORD_BYTES)),
                name=name,
                user_id=admin.id,
                approved_at=datetime.now(UTC).replace(tzinfo=None),
            )
            db.add(dj)
            db.flush()
            print(f"made the admin's dj profile: {dj.name} at opiumden.live/dj?name={handle}, streaming to {settings.DJ_STREAM_MOUNT}")
        elif name is not None:
            dj.name = name
        claimed = claim_unattributed_sets(db, dj)
        dj_name = dj.name
        db.commit()
    print(f"credited {claimed} set(s) with no dj to {dj_name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="create a guest dj login, reset its password, set its stream password, or turn it off or on"
    )
    parser.add_argument("--username", required=True, help="what they'll log in with, case doesn't matter")
    parser.add_argument("--name", help="what the site calls them, like Tracepoint")
    parser.add_argument("--mount", help="their icecast mount and handle, like tracepoint")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--disable", action="store_true", help="turn their login off and stop their mount connecting")
    action.add_argument("--enable", action="store_true", help="turn a login back on (approving a waiting request)")
    action.add_argument("--stream-password", action="store_true", help="type in their stream password instead of a random one")
    action.add_argument("--admin", action="store_true", help="make tyler's own dj profile (--username is his handle) and claim sets with no dj")
    args = parser.parse_args()

    init_db()
    login = args.username.strip().lower()
    if args.admin:
        set_admin_dj(check_mount(login), check_name(args.name) if args.name is not None else None)
    elif args.disable or args.enable:
        set_active(login, args.enable)
    elif args.stream_password:
        set_stream_password(login, read_stream_password())
    else:
        set_dj_guest(
            login,
            read_password(),
            check_name(args.name) if args.name is not None else None,
            check_mount(args.mount) if args.mount is not None else None,
        )
