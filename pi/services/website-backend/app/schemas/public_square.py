"""Public Square schemas: posts, comments and votes."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# Public Square Schemas
#
# Posts and comments are anonymous -- there's no author FK, just an
# optional free-text nickname. Length limits keep the SQLite file and the
# UI sane; they're not a security control (that's the rate limiter's job).
MAX_POST_TITLE_LENGTH = 200


MAX_POST_CONTENT_LENGTH = 10000


MAX_COMMENT_CONTENT_LENGTH = 5000


MAX_NICKNAME_LENGTH = 50


class PostBase(BaseModel):
    """Base post fields for creation."""
    title: str = Field(..., min_length=1, max_length=MAX_POST_TITLE_LENGTH, description="Post title")
    content: str = Field(..., min_length=1, max_length=MAX_POST_CONTENT_LENGTH, description="Post content")
    nickname: str | None = Field(None, max_length=MAX_NICKNAME_LENGTH, description="Optional display name")


class PostCreate(PostBase):
    """Schema for creating a new post. No auth -- anyone can post."""
    pass


class PostRead(PostBase):
    """Post data returned in API responses."""
    id: int
    score: int
    comment_count: int = 0
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


PostSortLiteral = Literal["top", "new"]


class PostList(BaseModel):
    """Paginated list of posts."""
    posts: list[PostRead]
    total: int
    page: int
    page_size: int
    total_pages: int


class CommentBase(BaseModel):
    """Base comment fields for creation."""
    content: str = Field(..., min_length=1, max_length=MAX_COMMENT_CONTENT_LENGTH, description="Comment content")
    nickname: str | None = Field(None, max_length=MAX_NICKNAME_LENGTH, description="Optional display name")


class CommentCreate(CommentBase):
    """Schema for creating a new comment. No auth -- anyone can comment."""
    pass


class CommentRead(CommentBase):
    """Comment data returned in API responses."""
    id: int
    post_id: int
    score: int
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class VoteRequest(BaseModel):
    """Schema for casting a vote on a post or comment."""
    value: Literal[1, -1] = Field(..., description="1 to upvote, -1 to downvote")


class VoteResult(BaseModel):
    """Schema returned after a vote is applied."""
    score: int = Field(..., description="Updated net score after this vote")
    your_vote: Literal[1, -1, 0] = Field(..., description="This visitor's current vote state; 0 means no vote (retracted)")
