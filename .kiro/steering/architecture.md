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
User Browser (Clerk session)
    │
    ├─► Next.js App (port 3000)
    │     ├── /api/chat  → Google Gemini (companion chat, direct)
    │     └── /api/vault → Google Gemini (memorial chat); first asks FastAPI
    │                      /api/vault/search for the memories relevant to the message
    │
    └─► FastAPI (port 8000), called directly by the browser for uploads and data
          Every request carries `Authorization: Bearer <Clerk session token>`.
          FastAPI verifies it against Clerk's public keys; the user id comes from the token.
          ├── PostgreSQL (documents, tasks, memories, embeddings)
          ├── Cloudflare R2, private bucket (original files, served by signed links; optional)
          │     uploads are checked by size, extension and file header (file_validation.py)
          ├── Google Gemini (scanned documents/PDFs OCR, embeddings)
          └── Groq (audio and video transcription via Whisper, document extraction)
```

Uploads go straight to FastAPI instead of through Next.js routes because hosted Next.js
limits request body size and uploads can be up to 50 MB.

## Key Decisions

**Why Next.js API routes for chat?**
The companion chat requires low latency. Routing through FastAPI would add an unnecessary hop. Chat goes directly to Gemini from the Next.js API route.

**Why FastAPI for documents and memories?**
Document processing (PDF parsing, file I/O, embeddings, DB writes) is compute-intensive and benefits from Python's ML ecosystem (PyPDF, LangChain). FastAPI handles this async.

**Why Clerk for auth?**
Clerk provides JWT tokens that can be verified on both Next.js (middleware) and FastAPI (via JWKS). This avoids rolling custom auth and keeps both services stateless. FastAPI never trusts a user id sent by the client; see `apps/api/app/core/auth.py`.

**Why a private bucket with signed links?**
Wills, policies and family photos are sensitive. Files are stored under `<user_id>/documents/` and `<user_id>/memories/` and shown through links that expire after an hour.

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

`user_profiles` holds one optional row per user: the loved one's name, relationship and date of
passing. The web AI routes read it server-side and add only the name and relationship to the
prompt; the date stays in the database for deadline features.

Task dates: `action_items.due_date` holds a calendar date and `due_source` says where it came from
(`document`, `suggested` or `manual`). All the date rules live in `app/services/deadlines.py`;
notifications and the dashboard summary are computed in `app/services/insights.py`. Only
`notification_dismissals` is stored for notifications.

Letter drafts ("Handle It For Me"): one row per task in `task_drafts`, written by
`app/services/letter_service.py`. The AI is given only numbered facts from the user's own document,
cites which ones it used, and has any number it invented replaced with `[CHECK THIS NUMBER]`.
The loved one's name and date of passing are never sent to the AI; they are filled in afterwards.

Tasks with no `document_id` are the default checklist (created once per user); tasks with a
`document_id` came from an uploaded document.

Transcripts: Groq Whisper first (`memory_service.transcribe_audio`); anything Groq can't take
(.mov, over 25 MB) or fails on goes to `gemini_client.gemini_transcribe`, which uploads the file to
Gemini's file store, reads it and deletes it. The Settings page lists this under Gemini.
Layout: `components/layout/app-shell.tsx` holds the signed-in frame. Below `lg` the sidebar is a
slide-in menu opened from the top bar. Keep new pages usable at phone width (wrap headers, avoid
fixed widths).
Deployment: `apps/api/Dockerfile` (migrates, then serves on `$PORT`) and `.github/workflows/ci.yml`.
Saved conversations: optional and off by default. `app/services/conversation_service.py` stores
Companion messages in `companion_messages` only when the person's `user_preferences` row says
so (checked on the server, not just in the browser), keeps the latest 500, and returns the latest
50 when the page opens. The Companion page saves each exchange after the reply. Anything that
stores more of a person's words must be added to export, removal and the Settings page together.
Crisis support: `apps/web/src/lib/companion-rules.ts` holds the word list for self-harm language
and the two support notes. The Companion route appends a note in code after the mode rules, and the
memorial chat route appends the urgent note and tells the AI not to speak as the person they lost.
Keep it in code: it must not depend on the AI rating a message correctly.
Companion context: `apps/web/src/lib/companion-context.ts` adds saved memories (only when the
message is about remembering) and open task titles (only when it is about practical matters) to the
Companion's prompt. Each is fetched from the API on demand, trimmed, cleaned and left out if the
fetch fails. Whatever is added to a prompt must also be listed on the Settings page
(`lib/privacy.ts`).
Estate insights: `app/services/estate_insights.py` works out ending dates, names shared between
documents, possible duplicates and papers that may be missing, from the data already extracted. It
is plain code with no AI call, and wording stays tentative ("may", "possibly"). Closing a
suggestion reuses `notification_dismissals` with an `insight:` key prefix. Ending dates within 60
days are also added to the notification bell by `app/services/insights.py`.
Fair use: `app/services/usage_service.py` holds the per-person limits (`LIMITS`) and counts recent
rows in `usage_events`. Put `dependencies=[Depends(limit_usage("kind"))]` (`app/core/usage.py`) on
any route that calls an AI service; it answers 429 with `Retry-After` before the AI is called. The
web chat routes call Gemini directly, so they count each message with `POST /api/usage/consume`
through `apps/web/src/lib/usage.ts`, which fails open if the API cannot be reached. Messages for
a reached limit must stay calm and never blame the person.
Schema changes go through Alembic (`apps/api/migrations`). The app's startup `create_all` only
creates missing tables and never alters existing ones, so it cannot apply a column change; write
a migration instead. The first migration only creates tables that are missing, so it is safe on a
database the app already created.

AI output is untrusted. `apps/api/app/services/extraction_schema.py` cleans every extraction
result before it is saved, and `apps/web/src/app/api/chat/route.ts` enforces the distress rules
in code (support mode above distress 6, task mode only below 3).

Memory embeddings (768 numbers from Gemini) are stored as JSON and compared in Python. That is
fine for hundreds of memories; move to pgvector if the vault grows much larger.
