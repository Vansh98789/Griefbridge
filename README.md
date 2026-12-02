# 🕯️ GriefBridge

**AI Grief Companion & Estate Intelligence Platform**

> *You don't have to navigate this alone.*

Built for **Kiroween 2026 Hackathon** — Category: **Frankenstein**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

---

## The Problem

When someone dies, the people left behind face a brutal double burden:

- **Crushing grief** with no support structure
- **100+ bureaucratic tasks** — probate, insurance claims, subscriptions, taxes, government agencies
- **Documents they've never seen** — wills, deeds, policies scattered everywhere
- **No roadmap**, no timeline, no one to ask

Lawyers charge $300/hr. Grief counselors don't do paperwork. No single tool handles both.

**60 million people face this every year in the US alone.**

---

## What GriefBridge Does

GriefBridge is a three-panel platform that handles both sides of loss simultaneously.

### 🤍 Panel 1 — The Companion
An AI grief agent that **detects emotional distress** and adapts in real time:
- Shifts from task-mode to pure support-mode when you're overwhelmed (enforced in code, not just asked of the AI)
- Draws on your saved memories when you're remembering, and your open tasks when you ask something practical
- Adds a gentle pointer to real support at very high distress or if your words suggest self-harm
- Optionally keeps your conversation so you can come back to it (off until you turn it on)
- Shows a live emotional state indicator (calm → grief → overwhelmed → hopeful)

### 📋 Panel 2 — Estate Intelligence Engine
Upload any document — will, insurance policy, bank statement, deed (PDF, scans, photos, Word):
- AI extracts **key entities, dates, monetary values, and action items**
- Builds a **checklist with real due dates** (from the document, from the date of passing, or set by you)
- **"Handle it for me"**: drafts a letter for a task from your document's own facts, and marks any number to check
- **Estate insights** across all documents: dates that are ending, names in several documents, possible duplicates, papers that may be missing
- A notification bell and a dashboard with your real progress

### 📷 Panel 3 — Memory Vault
Upload photos, voice memos, and videos:
- AI **describes photos and transcribes recordings** (including .mov and long recordings) and makes all memories searchable
- A viewer to look through and play memories back
- **Memorial chat** — grounded in the memories most relevant to what you say; never pretends to be the person

### ⚙️ Settings and privacy
- Plain wording about which service receives what
- Download everything as one file, or remove everything
- Fair-use limits that keep the free AI quotas working for everyone
- Works on phones as well as desktops

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| **Backend** | FastAPI (Python), SQLAlchemy async |
| **Migrations** | Alembic |
| **AI (Gemini, free tier)** | Companion chat, memorial chat, scanned-document OCR, photo descriptions, embeddings, transcripts Groq can't do |
| **AI (Groq, free tier)** | Audio transcription (Whisper large-v3-turbo), document reading and letter drafts (gpt-oss-120b). If Groq is missing or fails, Gemini does this work instead |
| **Database** | PostgreSQL, e.g. Neon (free tier, serverless) |
| **File storage (optional)** | Cloudflare R2, private bucket (free tier) |
| **Auth** | Clerk |
| **Monorepo** | Turborepo + pnpm workspaces |

---

## Project Structure

```
griefbridge/
├── apps/
│   ├── web/          # Next.js 14 frontend
│   └── api/          # FastAPI Python backend
│       ├── app/          # routers, services, models
│       ├── migrations/   # Alembic database migrations
│       └── tests/        # pytest suite
├── packages/
│   └── shared/       # TypeScript types & constants
└── .kiro/            # Kiro AI configuration
    ├── specs/        # Spec-driven development docs
    ├── steering/     # AI context & standards docs
    ├── hooks/        # Automated workflow hooks
    └── agents/       # Custom Kiro agents
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.11 to 3.13 (the pinned packages in `apps/api/requirements.txt` do not install on Python 3.14)
- pnpm 8+
- PostgreSQL (no extensions needed; memory search is done in the API)

### 1. Clone & Install

```bash
git clone https://github.com/yourusername/griefbridge
cd griefbridge
pnpm install
```

### 2. Configure Environment

```bash
# One template at the repo root covers both apps (see .env.example for where to get each free key)

# Frontend
cp .env.example apps/web/.env.local
# Fill in: GEMINI_API_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, NEXT_PUBLIC_API_URL

# Backend
cp .env.example apps/api/.env
# Fill in: GEMINI_API_KEY, GROQ_API_KEY, DATABASE_URL, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, FRONTEND_URL
# Optional: R2_* (Cloudflare R2, private bucket) to keep original files. Without it they are kept
# in apps/api/uploads on your machine (LOCAL_STORAGE_ENABLED=true), so photos still show locally.
# Web app: set NEXT_PUBLIC_GEMINI_TIER=paid only if your Gemini key really is on Google's paid plan.
# It changes what the Settings page tells people. On the free plan Google's terms let it use what
# is sent to improve its products, so keep it as "free" (the default) unless you have switched.
# (the API uses the Clerk publishable key to verify the session token the browser sends)
# Model names are overridable via GEMINI_MODEL, GEMINI_EMBEDDING_MODEL, GROQ_CHAT_MODEL, GROQ_WHISPER_MODEL
# Fair use: each person has generous per-minute and per-day allowances for AI actions (so one person
# cannot use up the free-tier quota for everyone). USAGE_LIMITS_ENABLED=false turns them off and
# USAGE_LIMIT_MULTIPLIER=2 doubles them. Like every schema change, it needs python -m alembic upgrade head.
```

### 3. Set Up Database

```bash
# Create database (or use a Neon connection string in DATABASE_URL)
createdb griefbridge

cd apps/api
python -m venv .venv
.venv\Scripts\activate  # Windows
pip install -r requirements.txt

# Create the tables. Safe to run on a database the app already created.
python -m alembic upgrade head

# Start the API
python -m uvicorn app.main:app --reload --port 8000
```

**After pulling new code, run `python -m alembic upgrade head` before starting the API.** Starting the
API creates missing tables on its own, but it can never add a column to a table that already exists,
so a new version that reads a new column fails until the migration has run.

When the data model changes, add a migration instead of editing tables by hand:
`python -m alembic revision -m "describe the change"`, edit the new file in
`apps/api/migrations/versions/`, then run `python -m alembic upgrade head`.

### Run the tests

```bash
cd apps/api
pip install -r requirements-dev.txt
python -m pytest
```

The tests use an in-memory SQLite database and replace Gemini, Groq and file storage with
stand-ins, so they need no keys and no network.

### 4. Start the Frontend

```bash
# From the griefbridge root: starts the API (port 8000) and the web app (port 3000) together.
# The API part updates the database first (alembic upgrade head), using apps/api/.venv.
pnpm dev
```

Only the web app: `pnpm --filter @griefbridge/web dev`. Only the API: `pnpm --filter @griefbridge/api dev`.
If pages say "We couldn't reach GriefBridge just now", the API isn't running.

Open [http://localhost:3000](http://localhost:3000)

### 5. Deploy

**API** (Railway, Render, Fly.io or any Docker host): build `apps/api/Dockerfile`, give it the same
variables as `apps/api/.env`, and set `FRONTEND_URL` to the web app's address (for CORS). The image
runs `alembic upgrade head` before it starts, listens on `$PORT`, and has a `/health` check.

```bash
docker build -t griefbridge-api apps/api
docker run --env-file apps/api/.env -p 8000:8000 griefbridge-api
```

**Web app** (Vercel): import the repo, set the root directory to `apps/web`, and add the variables
from `apps/web/.env.local`, with `NEXT_PUBLIC_API_URL` pointing at the deployed API.

**CI**: `.github/workflows/ci.yml` runs the API tests, checks that the migrations apply, and runs the
web unit tests, type check, lint and production build on every pull request.

### Before going live

Every test runs with Gemini, Groq, Clerk, the database and file storage replaced by stand-ins. Before
real people use it, try each part once with real keys: sign up, the Companion, uploading a document,
a letter draft, uploading a photo and a recording, the memorial chat, export and remove. Check the
model names in `.env.example` against what your Gemini and Groq accounts offer.

---

## How Kiro Was Used

This project was built entirely using Kiro IDE with the following features:

### Spec-Driven Development
The full feature spec lives in `.kiro/specs/griefbridge-core.md`. Every panel (Companion, Estate Intelligence, Memory Vault) was spec'd before implementation, with requirements, design decisions, and task breakdowns. This prevented scope creep and kept the AI on target.

### Steering Documents
Three steering files guide every Kiro response:
- `project-context.md` — tech stack, design system, shared types
- `ai-tone-guidelines.md` — therapeutic communication rules for the companion AI
- `architecture.md` — data flow, component structure, design decisions

### Agent Hooks
- **`lint-on-save`** — PostFileSave: runs `next lint` (ESLint) on every TypeScript save
- **`review-new-file`** — PostFileCreate: agent reviews new files against standards
- **`ai-tone-check`** — PostFileSave on companion/chat files: reminds agent of empathy guidelines

### Custom Agents
- **`grief-companion-agent`** — reviews and tests companion AI prompts for empathy, generates test conversations across emotional states
- **`estate-analyzer-agent`** — validates document extraction prompts against estate law knowledge

### AI Integration
Two free-tier providers are used instead of OpenAI (GPT-4o, Whisper, embeddings), so the project needs no paid API account:

- **Google Gemini**: companion chat and memorial chat (Next.js routes), scanned-document text extraction (vision), and embeddings (FastAPI).
- **Groq**: audio transcription with hosted Whisper, and structured document extraction (classification, entities, dates, amounts, action items) in JSON mode (FastAPI).

Gemini keeps the grief-sensitive conversations and image reading. Groq's free tier limits audio files to 25 MB. Extracted dates and amounts come from an AI model and should be checked against the original document.

---

## License

MIT — see [LICENSE](./LICENSE)

---

## Acknowledgements

Built with [Kiro IDE](https://kiro.dev) for Kiroween 2026 Hackathon.

Grief resources: [What's Your Grief](https://whatsyourgrief.com) · [The Dinner Party](https://thedinnerparty.org)
