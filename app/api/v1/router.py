from fastapi.routing import APIRouter
from app.modules.users.controllers import router as auth_router
from app.modules.motifs.controllers import router as motif_router
from app.modules.knowledge.controllers import router as knowledge_router
from app.modules.chat.controllers import router as chat_router

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(auth_router)
api_router.include_router(motif_router)
api_router.include_router(knowledge_router)
api_router.include_router(chat_router)