from typing import Any

from pydantic import ValidationError

from app.core.exceptions.errors import NotFoundError
from app.integrations.llm.base import ToolSpec
from app.modules.motifs.schemas import MotifFilters, MotifRead
from app.modules.motifs.services import MotifService
from app.modules.knowledge.schemas import SearchMode
from app.modules.knowledge.services import KnowledgeService

SEARCH_MOTIFS = ToolSpec(
    name="search_motifs",
    description=(
        "Search ThreadAI's motif library. Returns up to 10 motifs with slug, name, craft_type, "
        "category, and origin_region. Call it before recommending any motifs."
    ),
    parameters={
        "type": "object",
        "properties": {
            "query": {
                "type": "string",
                "description": "ONE keyword from a motif name, region, technique, or description, "
                "e.g. 'lotus' or 'wedding'. Leave it out to list a whole craft or category.",
            },
            "craft_type": {
                "type": "string",
                "enum": [
                    "jamdani",
                    "nakshi_kantha",
                    "muslin",
                    "shital_pati",
                    "tangail_saree",
                    "rajshahi_silk",
                ],
            },
            "category": {
                "type": "string",
                "enum": ["floral", "geometric", "nature", "figurative"],
            },
        },
    },
)

GET_MOTIF_DETAILS = ToolSpec(
    name="get_motif_details",
    description=(
        "Full details (technique, recommended_colors, occasions, description, source_reference) of one motif. Use a slug returned by search_motifs."
    ),
    parameters={
        "type": "object",
        "properties": {"slug": {"type": "string"}},
        "required": ["slug"],
    },
)

SEARCH_TEXTILE_KNOWLEDGE =ToolSpec(
    name="search_textile_knowledge",
    description= ("Search ThreadAI's verified Bangladeshi textile knowledge base (RAG) for craft history, materials, weaving/stitch techniques, color pairings, and layout guidelines."),
    parameters={
        "type": "object", 
        "properties": {"query": {"type": "string"}}, 
        "required": ["query"]
    },
)

TOOLS = [SEARCH_MOTIFS, GET_MOTIF_DETAILS, SEARCH_TEXTILE_KNOWLEDGE]

def summary(m: MotifRead) -> dict[str, Any]:
    return {
        "slug": m.slug,
        "name": m.name,
        "craft_type": m.craft_type.value,
        "category": m.category.value,
        "origin_region": m.origin_region,
    }
    
async def execute_tool(
    motifs: MotifService,knowledge: KnowledgeService, name: str, args: dict[str, Any]
) -> dict[str, Any]:
    try:
        if name == "search_motifs":
            filters = MotifFilters(
                q=args.get("query") or None,
                craft_type=args.get("craft_type"),
                category=args.get("category"),
                page_size=10,
            )
            page = await motifs.list_motifs(filters)
            return {"motifs": [summary(m) for m in page.items]}
        if name == "get_motif_details":
            motif = await motifs.get_motif(args["slug"])
            return motif.model_dump(mode="json", exclude={"id"})
        if name == "search_textile_knowledge":
            hits = await knowledge.search(
                args["query"], SearchMode.HYBRID, None, limit=3
            )
            if not hits:
                return {"found": False, "chunks": []}
            return {
                "found": True,
                "chunks": [h.model_dump(mode="json") for h in hits],
            }
        return {"error": f"Unknown tool: {name}"}
    except (ValidationError, NotFoundError, KeyError) as exc:
        return {"error": str(exc)} 