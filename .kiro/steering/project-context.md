---
inclusion: always
---

# GriefBridge — Project Steering Document

## What This Project Is

GriefBridge is an AI-powered grief companion and estate intelligence platform. It helps people who have just lost a loved one navigate both the emotional and bureaucratic challenges of bereavement — simultaneously.

Built for Kiroween 2026 Hackathon — Category: **Frankenstein** (stitching grief support + legal/estate automation + AI therapy + document intelligence)

## Three Core Panels

1. **The Companion** — An AI grief agent that detects emotional distress, adapts its tone, and shifts between support mode and task guidance mode. Never rushes the user. Always leads with empathy.

2. **Estate Intelligence** — Document upload and AI extraction pipeline. Users upload PDFs of wills, insurance policies, bank statements, deeds. AI extracts entities, dates, monetary values, and generates a prioritized action checklist with legal context.

3. **Memory Vault** — Upload photos, voice memos, and videos of the deceased. AI embeds memories and enables a "memorial chat" interface — grounded in what was left behind, not simulation.

## Tech Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS, Framer Motion, shadcn/ui components
- **Backend**: FastAPI (Python 3.11-3.13), SQLAlchemy async, PostgreSQL, Alembic migrations, pytest
- **AI**: free tiers only; do not add OpenAI or other paid APIs.
  - Google Gemini: companion chat, memorial chat, scanned-document OCR, embeddings
  - Groq: audio transcription (Whisper) and document extraction (JSON mode)
  - Model names live in env vars (`GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GROQ_CHAT_MODEL`, `GROQ_WHISPER_MODEL`); never hardcode them
- **Auth**: Clerk
- **Monorepo**: Turborepo + pnpm workspaces
- **Package manager**: pnpm (always use pnpm, never npm or yarn)

## Design System

- Dark memorial aesthetic: deep purples (#261b3c), warm candle oranges (#ff9035), ash grays
- Font: Playfair Display (serif headings) + Inter (body)
- Animations: Framer Motion for all transitions, candle flicker effect
- Emotion: Every UI decision should feel warm and unhurried — not clinical, not corporate

## Code Standards

- All TypeScript — strict mode
- Shared types in `packages/shared/src/types.ts` — always import from `@griefbridge/shared`
- API calls go through Next.js API routes (not direct to FastAPI from browser)
- Error states must be handled gracefully — the user is in a vulnerable state
- Never show technical errors to the user — translate them to human language

## Tone of All AI Interactions

The companion agent MUST:
- Lead with empathy, never task urgency
- Detect and respond to emotional distress signals
- Shift to support mode when distress is detected
- Never use clinical language ("deceased," "bereavement period") — use human language ("the person you lost," "this hard time")
- Validate feelings before offering solutions

## Important Files

- Shared types: `packages/shared/src/types.ts`
- Shared constants (timelines, categories, document types): `packages/shared/src/constants.ts`
- Default estate checklist (the only copy): `apps/api/app/services/task_service.py`
- Database migrations: `apps/api/migrations/versions/` (run `python -m alembic upgrade head`)
- Backend tests: `apps/api/tests/` (run `python -m pytest` from `apps/api`)
- Frontend tests: `apps/web/tests/` (run `pnpm --filter @griefbridge/web test`, needs Node 22+)
- Profile (who the user lost): `apps/api/app/routers/profile.py`, `apps/web/src/lib/profile.ts` (turns it into a safe prompt line)
- Gemini helper for the web routes: `apps/web/src/lib/gemini.ts`
- Next.js API routes: `apps/web/src/app/api/`
- FastAPI backend: `apps/api/app/`
- Document processor (core AI pipeline): `apps/api/app/services/document_processor.py`
