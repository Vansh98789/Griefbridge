[Home](../README.md) · [Features](FEATURES.md) · **How it works** · [Safety & privacy](SAFETY-AND-PRIVACY.md) · [Built with Kiro](BUILT-WITH-KIRO.md) · [Run it](SETUP.md) · [Deploy](DEPLOY.md)

---

# How it works

## The big picture

```mermaid
flowchart TD
    B["Browser<br/>signed in with Clerk"] --> N["Next.js app<br/>companion + memorial chat routes"]
    B --> F["FastAPI<br/>documents, memories, letters, insights"]
    N --> G1["Google Gemini<br/>chat"]
    F --> DB[("PostgreSQL<br/>Neon")]
    F --> R2[("Cloudflare R2<br/>private files")]
    F --> G2["Google Gemini<br/>scan OCR, embeddings"]
    F --> GQ["Groq<br/>Whisper, document reading, letters"]
```

Every call to FastAPI carries the Clerk session token. The API verifies it itself and takes the user id from the token.

## What happens when you upload a document

```mermaid
flowchart LR
    U[Upload] --> T["Read the text<br/>pypdf, or Gemini vision for scans"]
    T --> E["Groq extracts<br/>type, people, dates, amounts, tasks"]
    E --> V["Clean and validate<br/>AI output is untrusted"]
    V --> S[("Save to database")]
    S --> C["Checklist with due dates,<br/>alerts and insights"]
    C --> L["Handle It For Me<br/>drafts the letter"]
```

## Why it is built this way

- **Chat goes straight to Gemini from Next.js.** Fewer hops means faster replies when someone is waiting.
- **Uploads go straight to FastAPI.** Hosted Next.js limits request size and uploads can reach 50 MB.
- **Document work lives in Python.** PDF parsing, file handling and embeddings are simpler there.
- **A private bucket with expiring links** protects wills, policies and family photos.
- **Memory search runs in the API.** Embeddings are compared in Python, which is fine for hundreds of memories. pgvector is the next step if the vault grows.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| Backend | FastAPI (Python), SQLAlchemy async, Alembic migrations |
| AI | Google Gemini (chat, OCR, photo descriptions, embeddings) and Groq (Whisper, document reading, letter drafts), both on free tiers |
| Database | PostgreSQL, such as Neon's free tier |
| Files (optional) | Cloudflare R2, private bucket |
| Auth | Clerk |
| Repo | Turborepo and pnpm workspaces |
| Checks | pytest suite (240+ tests) and a GitHub Actions workflow |

Model names are set with environment variables, so they can change without code edits.

## Project layout

```
griefbridge/
├── apps/
│   ├── web/        Next.js frontend
│   └── api/        FastAPI backend (routers, services, migrations, tests)
├── packages/
│   └── shared/     TypeScript types and constants
├── docs/           These pages
└── .kiro/          Specs, steering, hooks and agents
```

---

Next: [Safety & privacy](SAFETY-AND-PRIVACY.md) · [Run it](SETUP.md)
