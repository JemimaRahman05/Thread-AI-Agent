from typing import Annotated

from fastapi import APIRouter, Query, status
from app.modules.users.dependencies import AdminDep
from app.modules.motifs.dependencies import MotifServiceDep
from app.modules.motifs.schemas import (
    Page,
    MotifCreate,
    MotifFilters,
    MotifRead,
    MotifUpdate,
)

router = APIRouter(prefix="/motifs", tags=["motifs"])


@router.get("", response_model=Page)
async def list_motifs(
    filters: Annotated[MotifFilters, Query()], 
    service: MotifServiceDep
):
    return await service.list_motifs(filters)


@router.get("/{slug}", response_model=MotifRead)
async def get_motif(slug: str, service: MotifServiceDep):
    return await service.get_motif(slug)


@router.post("", response_model=MotifRead, status_code=status.HTTP_201_CREATED)
async def create_motif(data: MotifCreate, service: MotifServiceDep, _: AdminDep):
    return await service.create_motif(data)


@router.patch("/{slug}", response_model=MotifRead)
async def update_motif(
    slug: str, data: MotifUpdate, service: MotifServiceDep, _: AdminDep
):
    return await service.update_motif(slug, data)


@router.delete("/{slug}", status_code=status.HTTP_204_NO_CONTENT)
async def archive_motif(slug: str, service: MotifServiceDep, _: AdminDep):
    await service.archive_motif(slug)
