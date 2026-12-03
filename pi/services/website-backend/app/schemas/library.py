"""Library schemas: asking to borrow a book off the shelf."""

from app.schemas.dj import _one_line
from pydantic import BaseModel, Field, field_validator

MAX_BOOK_TITLE_LENGTH = 200
MAX_BOOK_AUTHOR_LENGTH = 120
MAX_BORROWER_NAME_LENGTH = 80
MAX_BORROWER_CONTACT_LENGTH = 120
MAX_BORROW_NOTE_LENGTH = 1000


class LibraryBorrowRequest(BaseModel):
    """
    Someone asking to borrow a book from the /library shelf. The book's title and author
    come from the page (it's built from website/data/library.json, which the backend
    doesn't have), so they're just text for the email. Everything but the note is one
    line and can't be blank; the note keeps its line breaks and is optional.
    """
    book_title: str = Field(..., max_length=MAX_BOOK_TITLE_LENGTH)
    book_author: str = Field(..., max_length=MAX_BOOK_AUTHOR_LENGTH)
    name: str = Field(..., max_length=MAX_BORROWER_NAME_LENGTH)
    contact: str = Field(..., max_length=MAX_BORROWER_CONTACT_LENGTH, description="email, phone, carrier pidgeon, whatever works")
    note: str | None = Field(None, max_length=MAX_BORROW_NOTE_LENGTH)

    @field_validator("book_title", "book_author", "name", "contact", mode="before")
    @classmethod
    def squash_to_one_line(cls, value: object) -> object:
        """trims and flattens strings; anything else is left for the type check."""
        return _one_line(value) if isinstance(value, str) else value

    @field_validator("book_title", "book_author", "name", "contact")
    @classmethod
    def not_blank(cls, value: str) -> str:
        """rejects a field that was empty or only whitespace."""
        if not value:
            raise ValueError("can't be empty -- fill it in and send again")
        return value

    @field_validator("note", mode="before")
    @classmethod
    def trim_note(cls, value: object) -> object:
        """trims the note's ends, keeping its line breaks. blank means no note."""
        if not isinstance(value, str):
            return value
        return value.strip() or None
