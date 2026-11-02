# GriefBridge Core — Spec

## Overview

GriefBridge is an AI-powered platform that helps people navigate the death of a loved one. It combines grief emotional support, estate document intelligence, and memory preservation into one unified experience.

This spec covers the three core panels and their AI integrations.

---

## Requirements

### Panel 1: AI Grief Companion

- [ ] REQ-001: The companion shall maintain conversation history within a session
- [ ] REQ-002: The companion shall detect emotional distress signals in user messages and classify distress level (0-10)
- [ ] REQ-003: The companion shall shift to pure support mode when distress > 6, never mentioning tasks
- [ ] REQ-004: The companion shall shift to task-assist mode when user explicitly asks practical questions and distress < 4
- [ ] REQ-005: The companion shall return structured JSON with response content + emotional context
- [ ] REQ-006: The UI shall show a real-time emotional state indicator (calm, grief, overwhelmed, hopeful, etc.)
- [ ] REQ-007: The companion shall display a typing indicator while generating responses
- [ ] REQ-008: Messages shall support markdown rendering for the assistant's responses

### Panel 2: Estate Intelligence Engine

- [ ] REQ-010: Users shall be able to upload PDF, PNG, JPG, DOCX documents (max 50MB)
- [ ] REQ-011: The system shall extract raw text from PDFs using pypdf
- [ ] REQ-012: The system shall extract text from image documents using GPT-4o vision
- [ ] REQ-013: The AI shall classify each document into: will, insurance_policy, bank_statement, property_deed, tax_return, subscription, other
- [ ] REQ-014: The AI shall extract key entities (persons, organizations, accounts, properties)
- [ ] REQ-015: The AI shall extract important dates and flag critical ones (expiring policies, filing deadlines)
- [ ] REQ-016: The AI shall extract monetary values and classify as asset/liability/insurance/account
- [ ] REQ-017: The AI shall generate 1-5 prioritized action items per document
- [ ] REQ-018: Action items shall have: title, description, category, priority (critical/high/medium/low), timeline (week1/month1/month3/month6/year1), legalContext
- [ ] REQ-019: Anomalies (expiring policies, missing documents) shall be surfaced as dismissible alerts
- [ ] REQ-020: The estate overview shall aggregate assets, liabilities, and entity counts across all documents

### Panel 3: Memory Vault

- [ ] REQ-030: Users shall be able to upload photos (PNG, JPG, WEBP), voice memos (MP3, WAV, M4A), and videos (MP4, MOV)
- [ ] REQ-031: Voice memos shall be transcribed using OpenAI Whisper
- [ ] REQ-032: All memories shall be embedded using text-embedding-3-small for semantic search
- [ ] REQ-033: The memorial chat shall use uploaded memories as context for responses
- [ ] REQ-034: The memorial AI shall respond in the spirit of the deceased based on memories, not simulate them directly
- [ ] REQ-035: The memory grid shall display photos with previews and show type icons for audio/video

### Task Checklist

- [ ] REQ-040: The task list shall pre-populate with 8 default estate tasks (from shared constants)
- [ ] REQ-041: Additional tasks shall be added when documents are processed
- [ ] REQ-042: Tasks shall be filterable by timeline and category
- [ ] REQ-043: Tasks shall show a progress bar based on completion percentage
- [ ] REQ-044: Each task shall be expandable to show description and legal context
- [ ] REQ-045: Tasks shall be marked complete with a checkbox

### Authentication & Security

- [ ] REQ-050: All routes shall require Clerk authentication
- [ ] REQ-051: User data shall be scoped by user_id — users cannot access other users' data
- [ ] REQ-052: File uploads shall be validated for type and size before processing
- [ ] REQ-053: API keys shall never appear in frontend code — all AI calls go through API routes

---

## Design

### Emotional UX Principles

The design must feel warm, unhurried, and safe. The user is in a vulnerable state.

1. **Candle metaphor** — the app icon and primary decorative element is a candle flame. Warm amber (#ff9035) is the primary accent.
2. **Dark memorial palette** — deep purple backgrounds (#0d0a1a → #1a1030), not stark black
3. **Serif headings** — Playfair Display creates warmth and gravitas
4. **Slow animations** — transitions are gentle (0.4s+), nothing snappy or jarring
5. **Generous whitespace** — no information density overload

### Component Architecture

```
app/
├── (auth)/           # Clerk sign-in/sign-up pages
├── (dashboard)/      # Protected dashboard routes
│   ├── layout.tsx    # Sidebar + TopBar wrapper
│   ├── dashboard/    # Overview page
│   ├── companion/    # Panel 1: AI chat
│   ├── estate/       # Panel 2: Document upload
│   ├── vault/        # Panel 3: Memory upload + memorial chat
│   └── tasks/        # Estate checklist
└── api/              # Next.js API routes (proxies to FastAPI or direct OpenAI)
```

### AI Pipeline

```
Document Upload
    ↓
File type detection (PDF vs image)
    ↓
Text extraction (pypdf OR GPT-4o vision)
    ↓
GPT-4o structured extraction
    ↓
JSON: entities + dates + monetary values + action items + anomalies
    ↓
Save to PostgreSQL
    ↓
Return to frontend for display
```

---

## Tasks

### Task 1: Companion Chat API
Complete the `/api/chat` Next.js route with emotional context detection and JSON response format.

### Task 2: Document Processing Pipeline
Implement `document_processor.py` with PDF and image text extraction, then GPT-4o structured extraction.

### Task 3: Estate Upload UI
Build the drag-and-drop upload zone, document cards, and anomaly alerts.

### Task 4: Memory Vault UI
Build the memory grid with photo previews, type icons, and the memorial chat modal.

### Task 5: Task Checklist
Build the filterable task list with progress bar, priority indicators, and expandable legal context.

### Task 6: Sidebar Navigation
Build the sidebar with animated active indicator and all navigation items.

### Task 7: Landing Page
Build the public landing page with hero, stats, and feature panels.
