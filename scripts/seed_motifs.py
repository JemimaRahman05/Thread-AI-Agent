"""Load sample motifs into the database. Safe to run more than once."""
import asyncio
import json
from pathlib import Path
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from app.db.session import SessionLocal, engine
from app.modules.motifs.models import Motif
DATA_FILE = Path(__file__).parent / "data" / "motifs.json"

async def main() -> None:
    rows = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    async with SessionLocal() as session:
        stmt = (
            insert(Motif)
            .values(rows)
            .on_conflict_do_nothing(index_elements=["slug"])
            .returning(Motif.slug)
        )
        inserted = (await session.execute(stmt)).scalars().all()
        await session.commit()
        total = await session.scalar(select(func.count()).select_from(Motif))
    print(f"Inserted {len(inserted)} new motifs. Total in motif: {total}.")
    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(main())