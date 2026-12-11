# ThreadAI — AI-Powered Traditional Textile Knowledge & Design Assistant

> **Preserve Heritage. Design Faster. Grounded in Verified Craft Archives.**

ThreadAI is a B2B AI platform built for **Bangladesh's traditional textile and handicraft industry**—covering **Dhakai Jamdani, Nakshi Kantha, Dhakai Muslin, Sylhet Shital Pati, Tangail Saree, Rajshahi Silk, and Manipuri Tant**.

---

## Submission Links

| Deliverable | Link |
|---|---|
| **GitHub Repository** | https://github.com/JemimaRahman05/Thread-AI-Agent |
| **Live Backend (Swagger UI)** | https://thread-ai-agent.onrender.com/docs |
| **Demo Video (Google Drive)** | `PASTE_YOUR_GOOGLE_DRIVE_VIDEO_LINK_HERE` *(Set sharing to "Anyone with the link can view")* |

---

## Why ThreadAI? (Problem, Users & Business Model)

### Target Customers
- **Urban Boutique & Heritage F-Commerce Brands** in Dhaka, Chattogram, Narayanganj, and Tangail launching seasonal Eid, Pohela Boishakh, and wedding collections.
- **Textile & Fashion Designers** researching authentic Bangladeshi motifs, color palettes, and weaving/embroidery layouts.
- **Handicraft NGOs & Design Institutes** documenting traditional craft knowledge and training students.

### Problem Solved
- Authentic traditional motif research is scattered across archives and takes hours of manual work.
- Generic AI chatbots frequently hallucinate Bangladeshi motifs and lack verified local craft references.
- ThreadAI pairs a curated **PostgreSQL Motif Library (25 motifs)** with **Hybrid `pgvector` RAG (56+ chunks)** and **LLM Tool Calling** so designers receive accurate motif suggestions, color combinations, layouts, and verified references in English, Bangla, or Banglish—ready to hand off to weavers and artisans.

### Business Model
- **Boutique & Designer SaaS Plan (BDT 1,500–3,000/month):** Full AI Design Studio, unlimited motif search, and seasonal collection boards.
- **Handicraft NGO & University License (Annual B2B):** Shared craft archive access, custom motif curation, and team accounts.

---

## Core Features & Tech Stack

- **Traditional Textile Knowledge (Hybrid RAG):** PostgreSQL `pgvector` (768-dim embeddings) + full-text keyword search fused with Reciprocal Rank Fusion (RRF). Refuses to fabricate answers when no relevant chunks exist in the verified knowledge base.
- **AI Design Assistant (Multi-turn Chat + Tool Calling):** Powered by Google Gemini (`google-genai`) with 3 database-backed tools: `search_motifs`, `get_motif_details`, and `search_textile_knowledge`.
- **Motif & Pattern Library (Full CRUD + Search/Filter):** Filter by `craft_type`, `category`, `origin_region`, keyword search (`q`), sorting, and pagination. Write endpoints (`POST`, `PATCH`, `DELETE`) are restricted to `admin`.
- **JWT Authentication & Role-Based Access:** Argon2 password hashing (`pwdlib`), expiring JWT tokens (`pyjwt`), and database-backed roles (`admin`, `designer`).
- **MCP Server (HTTP `/mcp` + `stdio`):** Exposes 3 tools, 1 resource template (`threadai://motifs/{slug}`), and 1 prompt (`recommend_design`).
- **Heritage Web Frontend (`frontend/`):** Vanilla HTML/CSS/JS UI featuring AI Design Studio (with visual motif strip & color swatches), Motif Library, Knowledge RAG Explorer, and Seasonal Collections.

---

## Setup & Running Locally

### Prerequisites
- Python 3.13+ & [`uv`](https://docs.astral.sh/uv/)
- Docker & Docker Compose
- Google Gemini API Key

### 1. Clone & Configure Environment
```powershell
git clone https://github.com/JemimaRahman05/Thread-AI-Agent.git
cd Thread-AI-Agent
cp .env.example .env
```
Open `.env` and fill in:
- `DB_PASSWORD` (any strong password without `$`)
- `GEMINI_API_KEY` (from Google AI Studio)
- `JWT_SECRET` (at least 32 characters; generate with `uv run python -c "import secrets; print(secrets.token_urlsafe(48))"`)

### 2. Start Services with Docker Compose (Recommended)
```powershell
docker compose up --build -d
```
This starts:
- `thread-ai-db` (`pgvector/pgvector:pg17` on port `5435`, runs `scripts/init-db.sql`)
- `thread-ai-embedder` (`unsloth/embeddinggemma-300m` on port `8091`)
- `thread-ai-api` (runs `alembic upgrade head` automatically, serves on `http://127.0.0.1:8003`)

### 3. Seed Motifs & Ingest Knowledge Base (RAG)
```powershell
uv sync
uv run python -m scripts.seed_motifs
uv run python -m scripts.ingest_knowledge
```
- `seed_motifs` loads **25 authentic Bangladeshi motifs** from `scripts/data/motifs.json` (idempotent).
- `ingest_knowledge` chunks **8 markdown documents** (`scripts/data/knowledge/*.md`) and 25 motif summaries into **56 `pgvector` chunks**.

*(Optional — Local Dev Server instead of Docker backend):*
```powershell
docker compose up -d db embedder
uv run alembic upgrade head
uv run fastapi dev app/main.py
```
Local API runs at `http://127.0.0.1:8000/docs`.

### 4. Launch Frontend UI
```powershell
python -m http.server 5173 --directory frontend
```
Open `http://localhost:5173` in your browser (expects backend on `http://127.0.0.1:8000`).

### 5. Verify MCP Server (HTTP & stdio)
```powershell
uv run python -m scripts.mcp_check
uv run python -m scripts.mcp_check stdio
```

---

## Example API Requests (`/api/v1`)

### Auth (Register, Login, Profile)
```bash
# 1. Register a designer account (201 Created)
curl -X POST http://127.0.0.1:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "designer@boutique.com", "password": "StrongPassword123"}'

# 2. Login to get JWT (200 OK)
curl -X POST http://127.0.0.1:8000/api/v1/auth/login \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=designer@boutique.com&password=StrongPassword123"

# 3. Get current user (200 OK)
curl http://127.0.0.1:8000/api/v1/auth/me \
  -H "Authorization: Bearer <ACCESS_TOKEN>"
```

*(To promote a user to `admin` locally:)*
```powershell
docker compose exec db psql -U postgres -d threadai -c "UPDATE users SET role = 'admin' WHERE email = 'designer@boutique.com';"
```

### Motifs CRUD & Search
```bash
# List & filter motifs (public)
curl "http://127.0.0.1:8000/api/v1/motifs?craft_type=jamdani&category=floral"

# Get single motif by slug
curl http://127.0.0.1:8000/api/v1/motifs/panna-hajar-jamdani

# Create motif (Admin only -> 201 Created, non-admin -> 403 Forbidden)
curl -X POST http://127.0.0.1:8000/api/v1/motifs \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "mayur-jamdani",
    "name": "Mayur Jamdani",
    "craft_type": "jamdani",
    "category": "figurative",
    "origin_region": "Sonargaon, Narayanganj",
    "technique": "Discontinuous supplementary weft handloom weaving",
    "recommended_colors": ["Emerald Green", "Gold"],
    "occasions": ["Wedding", "Eid"]
  }'
```

### AI Design Chat & Hybrid RAG
```bash
# Multi-turn AI Design Assistant (uses DB tools + RAG)
curl -X POST http://127.0.0.1:8000/api/v1/chat \
  -H "Content-Type: application/json" \
  -d '{
    "content": "Suggest a Jamdani wedding saree design in red and gold",
    "history": []
  }'

# Direct Hybrid RAG search
curl "http://127.0.0.1:8000/api/v1/knowledge/search?q=jamdani%20weaving%20technique&mode=hybrid&limit=3"
```

---

## Project Architecture

```text
app/
├── main.py                    # FastAPI app, lifespan, CORS, /mcp mount, /health
├── api/v1/router.py           # Versioned /api/v1 router
├── core/                      # config.py, security.py (JWT+Argon2), exceptions/
├── db/                        # base.py, session.py (async SQLAlchemy), all_models.py
├── integrations/
│   ├── embeddings/            # HTTP client for text-embeddings-inference (768-dim)
│   └── llm/                   # GeminiProvider + tool calling loop
├── mcp/                       # server.py (Streamable HTTP /mcp) & stdio.py
└── modules/
    ├── users/                 # Auth & RBAC (admin / designer)
    ├── motifs/                # Motif CRUD, search, filter, pagination
    ├── knowledge/             # pgvector chunks, RRF hybrid search & ingest
    └── chat/                  # Multi-turn design assistant, prompts & 3 DB tools
```

---

## Data Sources & Attribution
- **Textile Knowledge Documents (`scripts/data/knowledge/`):** Summarized from UNESCO Intangible Cultural Heritage documentation (CC BY-SA 3.0 IGO), Wikipedia (CC BY-SA 4.0), and public historical textile records.
- **Motif Images (`scripts/data/motifs.json`):** Sourced from The Metropolitan Museum of Art Open Access (`CC0` Public Domain) and Wikimedia Commons (`CC0`, `Public Domain`, `CC BY-SA 3.0 / 4.0`).
