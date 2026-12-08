import enum
import uuid
from decimal import Decimal
from typing import Any
from sqlalchemy import Boolean, CheckConstraint, Enum, Integer, Numeric, String, Text, true
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base, TimeStampMixin 

class CraftType(str, enum.Enum):
    
    JAMDANI = "jamdani" 
    NAKSHI_KANTHA = "nakshi_kantha" 
    MUSLIN = "muslin" 
    SHITAL_PATI = "shital_pati" 
    TANGAIL_SAREE = "tangail_saree"
    RAJSHAHI_SILK = "rajshahi_silk"

class MotifCategory(str, enum.Enum):
    FLORAL = "floral" 
    GEOMETRIC = "geometric" 
    NATURE = "nature" 
    FIGURATIVE = "figurative"

class Motif(TimeStampMixin , Base):
    __tablename__ = "motifs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160))
    origin_region: Mapped[str]=mapped_column(String(120),index=True)
    technique:Mapped[str]=mapped_column(String(255))
    recommended_colors:Mapped[list[str]]=mapped_column(JSONB, default=list,server_default="[]")
    occasions:Mapped[list[str]]=mapped_column(JSONB, default=list,server_default="[]")
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    source_reference:Mapped[str]=mapped_column(String(255), default="", server_default="")
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True, default=None)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    
    craft_type : Mapped[CraftType] = mapped_column(
        Enum(CraftType , 
        native_enum=False,
        length=30,
        values_callable=lambda e: [m.value for m in e]),
    index=True,
    )
    category: Mapped[MotifCategory] = mapped_column(
        Enum(
            MotifCategory,
            native_enum=False,
            length=20,
            values_callable=lambda e: [m.value for m in e],
        ),
        index=True,
    )    