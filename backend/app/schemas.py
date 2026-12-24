from decimal import Decimal
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr, field_validator, model_validator


class MovieFilters(BaseModel):
    q: str = ""
    genre: str | None = None
    yearFrom: int | None = Field(default=None, ge=1, le=9999)
    yearTo: int | None = Field(default=None, ge=1, le=9999)
    minRating: Decimal | None = Field(default=None, ge=0, le=10)
    country: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")
    sort: Literal["rating", "popularity", "year"] = "rating"
    limit: int = Field(default=50, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=2**63 - 1)

    @model_validator(mode="after")
    def validate_year_range(self) -> Self:
        if self.yearFrom is not None and self.yearTo is not None and self.yearFrom > self.yearTo:
            raise ValueError("yearFrom must be less than or equal to yearTo")
        return self


class WatchService(BaseModel):
    name: str
    url: str


class Movie(BaseModel):
    id: str
    title: str
    year: int
    genres: list[str]
    country: str | None = None
    featuredYear: int | None = None
    externalRating: float | None = None
    averageRating: float | None = None
    popularity: float | None = None
    description: str | None = None
    poster: str | None = None
    services: list[WatchService]


class Country(BaseModel):
    code: str
    name: str


class MovieList(BaseModel):
    items: list[Movie]
    total: int
    featured: Movie | None
    countries: list[Country]


class RecommendedMovie(BaseModel):
    id: int
    slug: str
    movie: Movie


class RecommendationFilters(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limit: int = Field(default=50, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=2**63 - 1)


class RecommendationPage(BaseModel):
    items: list[RecommendedMovie]
    total: int
    strategy: Literal["content", "hybrid", "genres", "popularity"]


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=1024)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.strip().lower() if isinstance(value, str) else value


class Registration(Login):
    name: str = Field(min_length=1, max_length=100)
    password: SecretStr = Field(min_length=8, max_length=1024)

    @field_validator("name", mode="before")
    @classmethod
    def trim_name(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


class Account(BaseModel):
    name: str
    email: str
    genres: list[str]
    favorites: list[str]
    watchLater: list[str]
    ratings: dict[str, int]


class RatingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: int = Field(strict=True, ge=1, le=10)


class SavedRating(RatingInput):
    slug: str
    averageRating: float


class SavedFilm(BaseModel):
    saved: bool = Field(strict=True)


class GenreSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    genres: list[str] = Field(max_length=100)

    @field_validator("genres")
    @classmethod
    def unique_genres(cls, genres: list[str]) -> list[str]:
        if len(set(genres)) != len(genres):
            raise ValueError("Жанры не должны повторяться")
        return genres
