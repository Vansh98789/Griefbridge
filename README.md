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
- Shifts from task-mode to pure support-mode when you're overwhelmed
- Remembers what you've shared across the conversation
- Never rushes you toward action
- Shows a live emotional state indicator (calm → grief → overwhelmed → hopeful)

### 📋 Panel 2 — Estate Intelligence Engine
Upload any document — will, insurance policy, bank statement, deed:
- AI extracts **key entities, dates, monetary values, and action items**
- Generates a **prioritized checklist** (Week 1 → Year 1) with legal context
- Flags anomalies: *"This policy expires in 30 days — file the claim now"*
- Builds an estate knowledge graph across all documents

### 📷 Panel 3 — Memory Vault
Upload photos, voice memos, and videos:
- AI **transcribes audio** and embeds all memories for semantic search
- **Memorial chat** — a conversational interface grounded in what they left behind
- Not simulation — a compassionate bridge to what they meant to you

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| **Backend** | FastAPI (Python), SQLAlchemy async |
| **Database** | PostgreSQL + pgvector |
| **AI** | Google Gemini 1.5 Flash (free tier), Gemini embeddings |
| **Database** | Neon PostgreSQL (free tier, serverless) |
| **Auth** | Clerk |
| **Monorepo** | Turborepo + pnpm workspaces |

---

## Project Structure

```
griefbridge/
├── apps/
│   ├── web/          # Next.js 14 frontend
│   └── api/          # FastAPI Python backend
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
- Python 3.11+
- pnpm 8+
- PostgreSQL (with pgvector extension)

### 1. Clone & Install

```bash
git clone https://github.com/yourusername/griefbridge
cd griefbridge
pnpm install
```

### 2. Configure Environment

```bash
# Frontend
cp apps/web/.env.local.example apps/web/.env.local
# Fill in: OPENAI_API_KEY, NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY

# Backend
cp apps/api/.env.example apps/api/.env
# Fill in: OPENAI_API_KEY, DATABASE_URL, CLERK_SECRET_KEY
```

### 3. Set Up Database

```bash
# Create database
createdb griefbridge

# Enable pgvector extension
psql griefbridge -c "CREATE EXTENSION IF NOT EXISTS vector;"

# Start the API (creates tables on startup)
cd apps/api
python -m venv .venv
.venv\Scripts\activate  # Windows
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

### 4. Start the Frontend

```bash
# In a new terminal, from the griefbridge root:
pnpm --filter @griefbridge/web dev
```

Open [http://localhost:3000](http://localhost:3000)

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
- **`lint-on-save`** — PostFileSave: runs ESLint on every TypeScript save
- **`review-new-file`** — PostFileCreate: agent reviews new files against standards
- **`ai-tone-check`** — PostFileSave on companion/chat files: reminds agent of empathy guidelines

### Custom Agents
- **`grief-companion-agent`** — reviews and tests companion AI prompts for empathy, generates test conversations across emotional states
- **`estate-analyzer-agent`** — validates document extraction prompts against estate law knowledge

### MCP Integration
Document processing pipeline connects to OpenAI's APIs (GPT-4o vision, Whisper, embeddings) via the FastAPI backend, extending Kiro's reach into document AI.

---

## License

MIT — see [LICENSE](./LICENSE)

---

## Acknowledgements

Built with [Kiro IDE](https://kiro.dev) for Kiroween 2026 Hackathon.

Grief resources: [What's Your Grief](https://whatsyourgrief.com) · [The Dinner Party](https://thedinnerparty.org)
