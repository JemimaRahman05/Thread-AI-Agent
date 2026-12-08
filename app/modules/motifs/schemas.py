import uuid
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field

from app.modules.motifs.models import CraftType, MotifCategory


class MotifBase(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    craft_type: CraftType 
    category: MotifCategory
    origin_region: str = Field(min_length=2, max_length=120)
    technique:str = Field(min_length=2, max_length=255)
    recommended_colors:list[str] = Field(default_factory=list)
    occasions:list[str] = Field(default_factory=list)
    description: str = ""
    source_reference:str = ""
    image_url: str | None = None


class MotifCreate(MotifBase):
    slug: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=255)


class MotifUpdate(BaseModel):
    """Every field optional: only what the client sends is changed."""

    name: str | None = Field(default=None, min_length=2, max_length=255)
    craft_type: CraftType | None = None
    category: MotifCategory | None = None
    description: str | None = None
    origin_region: str | None = None 
    technique: str | None = None
    recommended_colors: list[str] | None = None
    occasions: list[str] | None = None
    source_reference : str | None = None
    image_url: str | None = None

class MotifRead(MotifBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str


class SortOption(str, Enum):
    NEWEST = "newest"
    NAME = "name"


class MotifFilters(BaseModel):
    
    q: str | None = Field(default=None, min_length=2, max_length=100)
    craft_type: CraftType | None = None
    category: MotifCategory | None = None
    origin_region: str | None = None 
    sort: SortOption = SortOption.NEWEST
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=10, ge=1, le=50)


class Page(BaseModel):
    items: list[MotifRead]
    total: int
    page: int
    page_size: int
    pages: int
