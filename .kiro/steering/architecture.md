---
inclusion: always
---

# GriefBridge Architecture Steering

## Monorepo Structure

```
griefbridge/
├── apps/
│   ├── web/          # Next.js 14 frontend
│   └── api/          # FastAPI Python backend
├── packages/
│   ├── shared/       # TypeScript types & constants (used by web)
│   ├── ui/           # Shared UI components (future)
│   └── ai-core/      # Shared AI utilities (future)
└── .kiro/            # Kiro configuration (NEVER gitignore this)
    ├── specs/
    ├── steering/
    ├── hooks/
    └── agents/
```

## Data Flow

```
User Browser
    ↓ HTTPS
Next.js App (port 3000)
    ↓ Internal API routes (/api/*)
    ├── /api/chat → OpenAI GPT-4o (direct, no backend needed)
    ├── /api/estate → FastAPI proxy → Document AI pipeline
    └── /api/vault → FastAPI proxy → Memory service + OpenAI
            ↓
        FastAPI (port 8000)
            ├── PostgreSQL (data persistence)
            └── OpenAI APIs (GPT-4o, Whisper, embeddings)
```

## Key Decisions

**Why Next.js API routes for chat?**
The companion chat requires low latency. Routing through FastAPI would add an unnecessary hop. Chat goes directly to OpenAI from the Next.js API route.

**Why FastAPI for documents and memories?**
Document processing (PDF parsing, file I/O, embeddings, DB writes) is compute-intensive and benefits from Python's ML ecosystem (PyPDF, LangChain). FastAPI handles this async.

**Why Clerk for auth?**
Clerk provides JWT tokens that can be verified on both Next.js (middleware) and FastAPI (via JWKS). This avoids rolling custom auth and keeps both services stateless.

**Why Turborepo?**
Shared TypeScript types between frontend and backend documentation. Single `pnpm dev` to run everything. Consistent linting and builds.

## Environment Variables

All secrets go in `.env.local` (frontend) and `.env` (backend). Never hardcode.
See `.env.example` for the full list.

## Database Schema

Three main tables:
- `estate_documents` — uploaded files + extracted AI data
- `action_items` — tasks generated from documents
- `memory_items` — vault memories + embeddings

pgvector extension enables semantic search over memories.
