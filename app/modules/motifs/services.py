from app.core.exceptions.errors import ConflictError, NotFoundError
from app.modules.motifs.models import Motif
from app.modules.motifs.repositories import MotifRepository
from app.modules.motifs.schemas import (
    Page,
    MotifCreate,
    MotifFilters,
    MotifRead,
    MotifUpdate,
)
import math

def to_read(motif: Motif) -> MotifRead:
    return MotifRead.model_validate(motif)


class MotifService:
    """Business rules"""

    def __init__(self, repo: MotifRepository) -> None:
        self.repo = repo

    async def create_motif(self, data: MotifCreate) -> MotifRead:
        if await self.repo.slug_exists(data.slug):
            raise ConflictError("Motif", data.slug)
        motif = await self.repo.add(Motif(**data.model_dump()))
        return to_read(motif)

    async def get_motif(self, slug: str) -> MotifRead:
        motif = await self.repo.get_by_slug(slug)
        if motif is None:
            raise NotFoundError("Motif", slug)
        return to_read(motif)

    async def list_motifs(self, filters: MotifFilters) -> Page:
        items, total = await self.repo.search(filters)
        return Page(
            items=[to_read(p) for p in items],
            total=total,
            page=filters.page,
            page_size=filters.page_size,
            pages=math.ceil(total / filters.page_size) if total else 0,
        )

    async def update_motif(self, slug: str, data: MotifUpdate) -> MotifRead:
        motif = await self.repo.get_by_slug(slug)
        if motif is None:
            raise NotFoundError("Motif", slug)
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(motif, field, value)
        await self.repo.save(motif)
        return to_read(motif)

    async def archive_motif(self, slug: str) -> None:
        motif = await self.repo.get_by_slug(slug)
        if motif is None:
            raise NotFoundError("Motif", slug)
        motif.is_active = False