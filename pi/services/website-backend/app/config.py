"""
Configuration settings for Website Backend API.

Loads environment variables and provides typed configuration objects.
"""


from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)

    # Database
    DATABASE_URL: str = "sqlite:///data/website_backend.db"
    
    # JWT Authentication
    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION_MINUTES: int = 43200  # 30 days

    # Public Square — salt mixed into visitor IPs before hashing for anonymous
    # vote/spam dedup. Raw IPs are never stored. Generate like JWT_SECRET,
    # e.g. `openssl rand -hex 32`.
    IP_HASH_SALT: str

    # Display kiosk remote control -- shared secret the surfcam agent on
    # displaytop sends (X-Kiosk-Token) to pick up remote presses and push its
    # key log. Empty turns those endpoints off. Generate with
    # `openssl rand -hex 32`; the same value goes in ~/surfcam-agent/kiosk-token
    # on displaytop (see pi/docs/services/display-kiosk.md).
    KIOSK_TOKEN: str = ""

    # Kiln logger -- shared secret the logger on castpi sends (X-Kiln-Token) to
    # store readings. Empty turns that endpoint off. Generate with
    # `openssl rand -hex 32`; the same value goes in /etc/kiln-logger/token on
    # castpi (see pi/docs/services/kiln-logger.md).
    KILN_TOKEN: str = ""

    # Presence agent -- shared secret the agent on fart-pi sends (X-Presence-Token) to
    # push who's home. Empty turns that endpoint off. Generate with
    # `openssl rand -hex 32`; the same value goes in /etc/presence-agent/token on
    # fart-pi (see pi/docs/services/presence-agent.md).
    PRESENCE_TOKEN: str = ""

    # Monitor agents -- shared secret the agent on each house machine sends (X-Monitor-Token)
    # to report its storage, memory and so on. Empty turns that endpoint off. Generate with
    # `openssl rand -hex 32`; the same value goes in /etc/monitor-agent/token on each
    # machine (see pi/docs/services/monitor-agent.md).
    MONITOR_TOKEN: str = ""

    # Where to get the outdoor forecast for the kiln's cooldown. City-level on purpose: it
    # goes to an outside service, and a few miles doesn't change the temperature much.
    KILN_WEATHER_LATITUDE: float = 32.8
    KILN_WEATHER_LONGITUDE: float = -117.2

    # The cloudflared container's name on the docker network (container_name in
    # pi/services/cloudflared/docker-compose.yml). Only requests from it get their
    # CF-Connecting-IP header believed for rate limits and vote dedup (app/rate_limit.py)
    TUNNEL_HOST: str = "cloudflared-tunnel"

    # CORS
    CORS_ORIGINS: str = ""
    
    # Photo Storage
    PHOTOS_DIR: str = "/app/photos"
    THUMBNAIL_MAX_WIDTH: int = 400
    THUMBNAIL_MAX_HEIGHT: int = 400
    THUMBNAIL_QUALITY: int = 85
    # quality for re-encoding HEIC/rotated uploads to JPEG (distinct from
    # THUMBNAIL_QUALITY -- this one is the full-size image, so it's higher)
    UPLOAD_JPEG_QUALITY: int = 90
    
    # Video Storage
    VIDEOS_DIR: str = "/app/videos"
    VIDEO_THUMBNAIL_WIDTH: int = 1280

    # Recipe Photo Storage
    RECIPE_PHOTOS_DIR: str = "/app/recipe_photos"

    # Photos Jude adds to kiln firings, a folder per firing (see website/docs/KILN.md)
    KILN_PHOTOS_DIR: str = "/app/kiln_photos"

    # Tyler's dental records and their manifest (records.json), copied over from the laptop
    # by pi/scripts/sync_dental.py. Private: only the admin or a share link can read them
    # (see pi/docs/services/dental-records.md)
    DENTAL_DIR: str = "/app/dental"

    # Entrance song: its mp3 and rendered wav (see pi/docs/services/entrance-song.md)
    ENTRANCE_DIR: str = "/app/entrance"

    # Speaker agent on displaytop, which plays everything on the big speakers
    # (see pi/docs/services/speaker-agent.md)
    SPEAKER_AGENT_URL: str = "http://192.168.1.192:8771"

    # Bt speaker on displaytop, which pairs phones with the big speakers
    # (see pi/docs/services/bt-speaker.md)
    BT_SPEAKER_URL: str = "http://192.168.1.192:8772"

    # Live dj stream: icecast's address on the docker network, the mount butt sends to,
    # and where finished sets are recorded (see pi/docs/services/dj-stream.md)
    ICECAST_URL: str = "http://dj-stream-icecast:8000"
    DJ_STREAM_MOUNT: str = "/live"
    DJ_SETS_DIR: str = "/app/dj_sets"

    # The opium den's music library: songs, their cover art, and files on their way in
    # (see pi/docs/services/music-library.md)
    MUSIC_DIR: str = "/app/music"
    # where the Dockerfile puts spotDL, in a venv of its own since it pins old fastapi
    SPOTDL_BIN_DIR: str = "/opt/spotdl/bin"

    # Outgoing email, for the opium den's live alerts (see pi/docs/services/dj-stream.md,
    # "Live alerts"). Any SMTP provider works; port 465 means implicit TLS, anything else
    # STARTTLS. An empty SMTP_HOST turns alerts and the library's borrow form off (both
    # answer 503).
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    # who the emails come from, like "Opium Den <den@tyler-schwenk.com>". the provider has
    # to be allowed to send as this address (a verified domain, or the account's own)
    MAIL_FROM: str = ""
    # where a new guest dj request gets emailed (Tyler's own address). Empty sends
    # nothing; the request still waits in the DJ admin page.
    DJ_GUEST_REQUEST_EMAIL: str = ""
    # where "can I borrow this?" requests from the /library shelf get emailed (Tyler's own
    # address). Empty turns the borrow form off (it answers 503).
    LIBRARY_BORROW_EMAIL: str = ""
    # the one reusable fart-pi share invite every approved guest dj gets (Tailscale admin
    # console, fart-pi, Share, reusable link). Empty means their booth says it's coming.
    DJ_GUEST_TAILSCALE_INVITE_URL: str = ""
    # where links in emails point: the den's own site (website/den), and the api for
    # one-click unsubscribe
    DEN_SITE_URL: str = "https://opiumden.live"
    PUBLIC_API_URL: str = "https://api.tyler-schwenk.com"

    # Pac-Tyler data (written by pac-tyler-updater, mounted as a volume)
    PAC_TYLER_DATA_DIR: str = "/app/pac-tyler"
    
    # API Metadata
    API_TITLE: str = "Website Backend API"
    API_VERSION: str = "1.0.0"
    API_DESCRIPTION: str = "Backend API for Public Square (forum) and photo galleries"

    @property
    def cors_origins_list(self) -> list[str]:
        """CORS_ORIGINS split up, plus the den's site."""
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        return [*origins, self.DEN_SITE_URL]


# Global settings instance
settings = Settings()
