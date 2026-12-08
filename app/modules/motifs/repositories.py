from sqlalchemy import Select, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.motifs.models import Motif
from app.modules.motifs.schemas import MotifFilters, SortOption

# A whitelist: user input picks a key, never raw SQL.
SORTS = {
    SortOption.NEWEST: Motif.created_at.desc(),
    SortOption.NAME: Motif.name.asc(),
}


class MotifRepository:
    """All SQL for Motifs lives here, and nothing else does."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_by_slug(self, slug: str) -> Motif | None:
        stmt = select(Motif).where(Motif.slug == slug, Motif.is_active.is_(True))
        return await self.session.scalar(stmt)

    async def slug_exists(self, slug: str) -> bool:
        return (
            await self.session.scalar(select(Motif.id).where(Motif.slug == slug))
            is not None
        )

    async def add(self, motif: Motif) -> Motif:
        self.session.add(motif)
        return await self.save(motif)

    async def save(self, motif: Motif) -> Motif:
        await self.session.flush()  # send pending SQL now, inside this transaction
        await self.session.refresh(motif)  # re-read DB values: ids, defaults, rounded prices
        return motif

    def _filtered(self, f: MotifFilters) -> Select:
        stmt = select(Motif).where(Motif.is_active.is_(True))
        if f.q:
            pattern = f"%{f.q}%"
            stmt = stmt.where(
                or_(
                    Motif.name.ilike(pattern),
                    Motif.origin_region.ilike(pattern),
                    Motif.technique.ilike(pattern),
                    Motif.description.ilike(pattern),
                )
            )
        if f.category:
            stmt = stmt.where(Motif.category == f.category)
        if f.craft_type :
            stmt = stmt.where(Motif.craft_type  == f.craft_type )
        if f.origin_region :
            stmt = stmt.where(func.lower(Motif.origin_region) == f.origin_region.lower() )
        return stmt

    async def search(self, f: MotifFilters) -> tuple[list[Motif], int]:
        base = self._filtered(f)
        total = await self.session.scalar(
            select(func.count()).select_from(base.subquery())
        )
        stmt = (
            base.order_by(SORTS[f.sort], Motif.id)
            .offset((f.page - 1) * f.page_size)
            .limit(f.page_size)
        )
        items = (await self.session.scalars(stmt)).all()
        return list(items), total or 0
