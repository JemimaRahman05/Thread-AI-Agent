from typing import Annotated

from fastapi import Depends

from app.integrations.llm.dependencies import LLMDep
from app.modules.motifs.dependencies import MotifServiceDep 
from app.modules.chat.services import ChatService
from app.modules.knowledge.dependencies import KnowledgeServiceDep 

def get_chat_service(llm: LLMDep, motifs: MotifServiceDep,knowledge: KnowledgeServiceDep) -> ChatService:
    return ChatService(llm, motifs, knowledge)


ChatServiceDep = Annotated[ChatService, Depends(get_chat_service)]