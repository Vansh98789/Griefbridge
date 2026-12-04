[Home](../README.md) · [Features](FEATURES.md) · [How it works](ARCHITECTURE.md) · [Safety & privacy](SAFETY-AND-PRIVACY.md) · [Built with Kiro](BUILT-WITH-KIRO.md) · **Run it** · [Deploy](DEPLOY.md)

---

# Run it locally

Everything here uses free tiers. No credit card is needed.

## You need

- Node.js 18 or newer
- Python 3.11 to 3.13 (the pinned packages do not install on Python 3.14)
- pnpm 8 or newer
- A PostgreSQL database. A free [Neon](https://neon.tech) one works.

## 1. Install

```bash
git clone https://github.com/Vansh98789/Griefbridge
cd Griefbridge
pnpm install
```

## 2. Get your free keys

| Key | Where | Used for |
|---|---|---|
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/app/apikey) | Chat, scans, embeddings |
| `GROQ_API_KEY` | [Groq console](https://console.groq.com/keys) | Transcription, document reading, letters |
| Clerk keys | [Clerk dashboard](https://dashboard.clerk.com) | Sign-in |
| `DATABASE_URL` | [Neon](https://neon.tech) | Database |

## 3. Set the environment files

`.env.example` at the root lists every variable. Copy it twice:

```bash
cp .env.example apps/web/.env.local     # the website
cp .env.example apps/api/.env           # the API
```

- **Website** (`apps/web/.env.local`): `GEMINI_API_KEY`, the two Clerk keys, `NEXT_PUBLIC_API_URL`.
- **API** (`apps/api/.env`): `GEMINI_API_KEY`, `GROQ_API_KEY`, `DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `FRONTEND_URL`.
- The Groq key goes in the API file only. Restart the API after you change a `.env` file.
- Cloudflare R2 is optional. Without it, original files stay in `apps/api/uploads` on your machine.

## 4. Set up the database and start the API

```bash
cd apps/api
python -m venv .venv
.venv\Scripts\activate            # Windows
pip install -r requirements.txt
python -m alembic upgrade head    # creates the tables
python -m uvicorn app.main:app --reload --port 8000
```

After pulling new code, run `python -m alembic upgrade head` again before you start the API.

## 5. Start everything

From the repo root:

```bash
pnpm dev
```

This starts the API on port 8000 and the website on port 3000. Open [http://localhost:3000](http://localhost:3000).

If a page says "We couldn't reach GriefBridge just now", the API is not running.

## Run the tests

```bash
cd apps/api
pip install -r requirements-dev.txt
python -m pytest
```

The tests use an in-memory database and replace Gemini, Groq and file storage, so they need no keys and no internet.

## Before a demo

The tests use stand-ins for every outside service. Try each part once with your real keys: sign up, the Companion, a document upload, a letter draft, a photo and a recording, the memorial chat, and export or remove.

---

Next: [Deploy it](DEPLOY.md)
