"""The Kitchen schemas: recipes, tags and recipe photos."""

import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Recipe Schemas
#
# Recipes are submitted anonymously from a public form (no author FK, same
# pattern as Public Square) -- every field is optional so the form can be
# filled out quickly from a phone. Create is public + rate-limited; edit and
# delete require admin auth (see recipes.py).
MAX_RECIPE_NAME_LENGTH = 200


MAX_RECIPE_DESCRIPTION_LENGTH = 10000


MAX_RECIPE_LINK_LENGTH = 500


MAX_TAG_NAME_LENGTH = 50


MAX_TAGS_PER_RECIPE = 20


MAX_PHOTOS_PER_RECIPE = 12


LINK_SCHEME_PATTERN = re.compile(r"^https?://", re.IGNORECASE)


def normalize_recipe_link(link: str | None) -> str | None:
    """
    Clean up a recipe link so it's always a clickable, absolute URL.

    Trims whitespace and prepends `https://` if the user typed a bare
    domain (e.g. "allrecipes.com/..." instead of "https://allrecipes.com/...")
    -- otherwise it'd render as a broken relative link on the frontend.
    Used by both recipe creation (multipart form field, no pydantic model)
    and RecipeUpdate's validator below, so the behavior stays identical
    however the link was set.

    Args:
        link: Raw link text as submitted, or None.

    Returns:
        A normalized absolute URL, or None if link was empty/None.
    """
    if link is None:
        return None
    trimmed = link.strip()
    if not trimmed:
        return None
    if not LINK_SCHEME_PATTERN.match(trimmed):
        trimmed = f"https://{trimmed}"
    return trimmed


class TagRead(BaseModel):
    """Tag data returned in API responses."""
    id: int
    name: str

    model_config = ConfigDict(from_attributes=True)


class TagWithCount(TagRead):
    """Tag data with how many recipes currently use it, for the filter UI."""
    recipe_count: int = Field(..., description="Number of recipes tagged with this tag")


class RecipePhotoRead(BaseModel):
    """Recipe photo data returned in API responses."""
    id: int
    recipe_id: int
    filename: str
    width: int | None = None
    height: int | None = None
    file_size: int | None = None
    mime_type: str | None = None
    display_order: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RecipeRead(BaseModel):
    """Recipe data returned in API responses, including tags and photos."""
    id: int
    name: str | None = None
    description: str | None = None
    link: str | None = None
    created_at: datetime
    updated_at: datetime | None = None
    tags: list[TagRead] = []
    photos: list[RecipePhotoRead] = []

    model_config = ConfigDict(from_attributes=True)


class RecipeUpdate(BaseModel):
    """
    Schema for editing an existing recipe. Admin-only.

    `tags`, when provided, is a full replacement of the recipe's tag list
    (not a merge) -- the router diffs it against the current tags.
    """
    name: str | None = Field(None, max_length=MAX_RECIPE_NAME_LENGTH)
    description: str | None = Field(None, max_length=MAX_RECIPE_DESCRIPTION_LENGTH)
    link: str | None = Field(None, max_length=MAX_RECIPE_LINK_LENGTH)
    tags: list[str] | None = Field(
        None, max_length=MAX_TAGS_PER_RECIPE, description="Full replacement tag list"
    )

    @field_validator("link")
    @classmethod
    def _normalize_link(cls, v: str | None) -> str | None:
        """Reuses normalize_recipe_link so edits get the same https:// prepend as creation."""
        return normalize_recipe_link(v)
