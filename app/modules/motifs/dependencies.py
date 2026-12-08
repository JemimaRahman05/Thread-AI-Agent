from typing import Annotated

from fastapi import Depends

from app.db.session import SessionDep
from app.modules.motifs.repositories import MotifRepository
from app.modules.motifs.services import MotifService


def get_motif_repository(session: SessionDep) -> MotifRepository:
    return MotifRepository(session)


MotifRepositoryDep = Annotated[MotifRepository, Depends(get_motif_repository)]


def get_motif_service(repo: MotifRepositoryDep) -> MotifService:
    return MotifService(repo)


MotifServiceDep = Annotated[MotifService, Depends(get_motif_service)]
