from fastapi import APIRouter
from app.modules.chat.dependencies import ChatServiceDep

from app.modules.chat.schemas import (
    ConversationRequest,
    AssistantResponse
)

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=AssistantResponse)
async def chat(data: ConversationRequest, service: ChatServiceDep) -> AssistantResponse:
    return await service.reply(data)