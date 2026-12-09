import json
from typing import Any

from mcp import types
from mcp.server.lowlevel import Server
from mcp.server.streamable_http_manager import (
    StreamableHTTPASGIApp,
    StreamableHTTPSessionManager,
)
from mcp.shared.exceptions import MCPError

from app.core.exceptions.errors import NotFoundError
from app.db.session import SessionLocal
from app.modules.motifs.repositories import MotifRepository
from app.modules.motifs.schemas import MotifFilters
from app.modules.motifs.services import MotifService
from app.modules.chat.tools import TOOLS, execute_tool
from app.modules.knowledge.repositories import KnowledgeRepository
from app.modules.knowledge.services import KnowledgeService
from app.integrations.embeddings.dependencies import get_embedding_client

async def list_tools(ctx, params) -> types.ListToolsResult:
    tools = [
        types.Tool(
            name=spec.name,
            description=spec.description,
            input_schema=spec.parameters,
        )
        for spec in TOOLS
    ]
    return types.ListToolsResult(tools=tools)


async def call_tool(ctx, params: types.CallToolRequestParams) -> types.CallToolResult:
    async with SessionLocal() as session:
        motifs =MotifService(MotifRepository(session))
        knowledge = KnowledgeService(KnowledgeRepository(session), get_embedding_client())
        result: dict[str, Any] = await execute_tool(
            motifs,knowledge, params.name, params.arguments or {}
        )
    return types.CallToolResult(
        content=[types.TextContent(text=json.dumps(result, ensure_ascii=False))],
        is_error="error" in result,
    )


MOTIF_URI = "threadai://motifs/"

async def list_resources(ctx, params) -> types.ListResourcesResult:
    async with SessionLocal() as session:
        motifs = MotifService(MotifRepository(session))
        page = await motifs.list_motifs(MotifFilters(page_size=50))
    return types.ListResourcesResult(
        resources=[
            types.Resource(
                uri=f"{MOTIF_URI}{p.slug}",
                name=p.name,
                mime_type="application/json",
            )
            for p in page.items
        ]
    )


async def list_resource_templates(
    ctx, params
) -> types.ListResourceTemplatesResult:
    template = types.ResourceTemplate(
        uri_template=f"{MOTIF_URI}{{slug}}",
        name="motif",
        description="One motif as JSON.",
        mime_type="application/json",
    )
    return types.ListResourceTemplatesResult(resource_templates=[template])


async def read_resource(
    ctx, params: types.ReadResourceRequestParams
) -> types.ReadResourceResult:
    if not params.uri.startswith(MOTIF_URI):
        raise MCPError(-32002, f"Unknown resource: {params.uri}")
    slug = params.uri.removeprefix(MOTIF_URI)
    async with SessionLocal() as session:
        motifs = MotifService(MotifRepository(session))
        try:
            motif = await motifs.get_motif(slug)
        except NotFoundError as exc:
            raise MCPError(-32002, str(exc)) from exc
    text = json.dumps(motif.model_dump(mode="json", exclude={"id"}))
    return types.ReadResourceResult(
        contents=[
            types.TextResourceContents(
                uri=params.uri, mime_type="application/json", text=text
            )
        ]
    )


DESIGN_PROMPT = types.Prompt(
    name="recommend_design",
    description="Recommend a Bangladeshi traditional textile design concept.",
    arguments=[
        types.PromptArgument(name="craft_type", required=True),
        types.PromptArgument(name="product", required=True),
        types.PromptArgument(name="occasion", required=True),
        types.PromptArgument(name="preferred_color", required=True),
    ],
)


async def list_prompts(ctx, params) -> types.ListPromptsResult:
    return types.ListPromptsResult(prompts=[DESIGN_PROMPT])


async def get_prompt(
    ctx, params: types.GetPromptRequestParams
) -> types.GetPromptResult:
    if params.name != DESIGN_PROMPT.name:
        raise MCPError(-32602, f"Unknown prompt: {params.name}")
    args = params.arguments or {}
    required = ("craft_type", "product", "occasion", "preferred_color")
    missing = [k for k in required if k not in args]
    if missing:
        raise MCPError(-32602, f"Missing required arguments: {', '.join(missing)}")
    text = (
        f"Design a {args['product']} in {args['craft_type']} style for {args['occasion']} "
        f"using {args['preferred_color']}. Call search_motifs and search_textile_knowledge first, "
        "then provide motifs, color palette, layout, and verified references."
    )
    return types.GetPromptResult(
        messages=[
            types.PromptMessage(role="user", content=types.TextContent(text=text))
        ]
    )


server = Server(
    "threadai",
    on_list_tools=list_tools,
    on_call_tool=call_tool,
    on_list_resources=list_resources,
    on_list_resource_templates=list_resource_templates,
    on_read_resource=read_resource,
    on_list_prompts=list_prompts,
    on_get_prompt=get_prompt,
)

session_manager = StreamableHTTPSessionManager(app=server)
mcp_asgi_app = StreamableHTTPASGIApp(session_manager)