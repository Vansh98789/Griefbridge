# GriefBridge Core — Spec

## Overview

GriefBridge is an AI-powered platform that helps people navigate the death of a loved one. It combines grief emotional support, estate document intelligence, and memory preservation into one unified experience.

This spec covers the three core panels and their AI integrations.

**Status note.** Requirements REQ-001 to REQ-053 (and REQ-054 to REQ-056) are implemented in code. The checkboxes are intentionally left unticked: the backend has an automated test suite (`apps/api/tests`, run with `pytest`) that mocks Gemini, Groq, Clerk keys and storage, but nothing has been verified end to end with the real services. Tick a requirement once you have checked it by hand. Requirements REQ-060 to REQ-105 (the letter drafter, profile, deadlines, notifications, dashboard, playing memories back, and settings with export and removal) are implemented in code on the same terms.

Features still to build: none. Every requirement below (REQ-001 to REQ-165) is implemented in code and covered by the automated tests where code can be tested. What remains is checking each part once with real keys (see README, "Before going live"), then ticking the boxes. Two choices were made conservatively and are worth reviewing: the crisis-support wording (REQ-150 to REQ-153, generic, no phone numbers) and saved conversations being off until turned on (REQ-140 to REQ-146).

Known gaps: nothing has run against the real Gemini, Groq, Clerk, Postgres or R2 services, and the model names in `.env.example` should be checked against your accounts. There are no browser (end-to-end) tests; the frontend's logic is covered by unit tests, type checks, lint and a production build in CI.

---

## Requirements

### Panel 1: AI Grief Companion

- [ ] REQ-001: The companion shall maintain conversation history within a session
- [ ] REQ-002: The companion shall detect emotional distress signals in user messages and classify distress level (0-10)
- [ ] REQ-003: The companion shall shift to pure support mode when distress > 6, never mentioning tasks
- [ ] REQ-004: The companion shall shift to task-assist mode only when the user explicitly asks practical questions and distress < 3 (the threshold in `steering/ai-tone-guidelines.md`). The server enforces this: the mode is forced to support above that level, and above distress 6 a reply that talks about tasks is regenerated once and then replaced with a calm fallback
- [ ] REQ-005: The companion shall return structured JSON with response content + emotional context
- [ ] REQ-006: The UI shall show a real-time emotional state indicator (calm, grief, overwhelmed, hopeful, etc.)
- [ ] REQ-007: The companion shall display a typing indicator while generating responses
- [ ] REQ-008: Messages shall support markdown rendering for the assistant's responses

### Panel 2: Estate Intelligence Engine

- [ ] REQ-010: Users shall be able to upload PDF, PNG, JPG, WEBP, DOCX documents (max 50MB). Legacy .doc is not supported; users are asked to save as .docx or PDF
- [ ] REQ-011: The system shall extract raw text from PDFs using pypdf
- [ ] REQ-012: The system shall extract text from image documents and scanned PDFs (PDFs with no text layer) using Gemini vision, and from .docx files by reading the document XML
- [ ] REQ-013: The AI shall classify each document into: will, insurance_policy, bank_statement, property_deed, tax_return, subscription, other
- [ ] REQ-014: The AI shall extract key entities (persons, organizations, accounts, properties)
- [ ] REQ-015: The AI shall extract important dates and flag critical ones (expiring policies, filing deadlines)
- [ ] REQ-016: The AI shall extract monetary values and classify as asset/liability/insurance/account
- [ ] REQ-017: The AI shall generate 1-5 prioritized action items per document
- [ ] REQ-018: Action items shall have: title, description, category, priority (critical/high/medium/low), timeline (week1/month1/month3/month6/year1), legalContext
- [ ] REQ-019: Anomalies (expiring policies, missing documents) shall be surfaced as dismissible alerts. A dismissed alert stays dismissed across visits (saved on the document)
- [ ] REQ-020: The estate overview shall aggregate assets, liabilities, and entity counts across all documents. Amounts in different currencies are never added together (the most common currency is used and the rest are reported as left out), and the overview tells the user to check the figures against the originals
- [ ] REQ-021: AI output shall be validated before it is saved or shown: unknown categories, priorities, urgencies and document types fall back to safe values, and money amounts must be real numbers

### Panel 3: Memory Vault

- [ ] REQ-030: Users shall be able to upload photos (PNG, JPG, WEBP), voice memos (MP3, WAV, M4A), and videos (MP4, MOV)
- [ ] REQ-031: Voice memos and videos shall be transcribed with Whisper hosted on Groq (free tier; OpenAI's Whisper API was dropped because it is paid). Files Groq can't take (.mov, or over its 25 MB limit), and any Groq attempt that fails, are transcribed with Gemini instead: the file is uploaded to Gemini's file store, read, and deleted straight after
- [ ] REQ-032: All memories shall be embedded using Gemini embeddings for semantic search
- [ ] REQ-033: The memorial chat shall use the memories most relevant to each message (semantic search over embeddings) as context for responses
- [ ] REQ-034: The memorial AI shall respond in the spirit of the deceased based on memories, not simulate them directly
- [ ] REQ-035: The memory grid shall display photos with previews (originals kept in a private R2 bucket and shown through expiring signed links) and show type icons for audio/video
- [ ] REQ-036: Each photo shall get a short AI-written description when uploaded, and users shall be able to add or edit a note on any memory. Both are used for search and the memorial chat, and editing a note refreshes the search index
- [ ] REQ-037: When neither service can make a transcript, the memory shall still be saved and the user told so

### Profile (who the user lost)

- [ ] REQ-070: Onboarding shall ask, optionally, for the loved one's name, who they were to the user, and the date they passed, and shall save the answers (`PUT /api/profile`). Nothing is required, and a failed save never blocks the user from continuing
- [ ] REQ-071: The user shall be able to change these details at any time (`/onboarding?edit=1`, linked from the dashboard)
- [ ] REQ-072: The companion and the memorial chat shall be told the person's name and relationship, and shall use the name naturally and sparingly. The date of passing is never sent to an AI model
- [ ] REQ-073: Names shall be cleaned before storage and again before use in a prompt (no line breaks, control characters or quotes), so a name cannot carry instructions into an AI prompt
- [ ] REQ-074: The date of passing shall not be in the future or before 1900. It is stored so later features can compute real due dates for tasks

### Deadlines, Notifications and Dashboard

- [ ] REQ-080: Every task shall be able to carry a real due date, with a recorded source: `document` (the document states a deadline), `suggested` (worked out from the date of passing and the task's timeline bucket: week 1 = +7 days, month 1 = +30, 3 months = +90, 6 months = +182, year 1 = +365), or `manual` (set by the user)
- [ ] REQ-081: The AI shall report a task date only when a document explicitly states one; it must never estimate a date. Anything that is not a real calendar date is ignored
- [ ] REQ-082: Only suggested dates are recalculated automatically (when the date of passing is added, changed or removed, and for tasks created before dates existed). Dates from a document or set by the user are never overwritten
- [ ] REQ-083: The user shall be able to change any task's date, and return to the suggested date with one action
- [ ] REQ-084: Dates shall be worded calmly, as guidance and not as a verdict: no "overdue", "late", "urgent" or exclamation marks. The wording shall say where the date came from
- [ ] REQ-085: The bell in the top bar shall list tasks due within 7 days or past their date, and critical or high-urgency document alerts. Each item can be dismissed, and dismissed items return only if the situation changes (for example, the date moves)
- [ ] REQ-086: Notifications shall be worked out from the user's data on request. Only dismissals are stored. What the bell shows shall not depend on which page was opened first
- [ ] REQ-087: The browser sends its own local date so "today" matches the user's timezone. A date far from the server's is ignored
- [ ] REQ-088: The dashboard shall show real figures: documents, memories, task progress, how many tasks are worth a look soon, the next three tasks, and the most important active alerts. The "upload your first document" prompt shall appear only when there are no documents
- [ ] REQ-089: Tasks shall be filterable to those worth a look soon, and sorted by priority and then by date

### Playing Memories Back

- [ ] REQ-090: Clicking a memory shall open a larger viewer: the photo at full size, or a player for a voice memo or video, with its note, date and written details
- [ ] REQ-091: The viewer shall move between memories with Previous and Next buttons and the left and right arrow keys (wrapping around), and close with Escape or by clicking outside. Arrow keys are left to a player while it has focus, because they seek within a recording
- [ ] REQ-092: Automatic text shall be labelled as automatic: a photo's description "may not be exact", and a transcript "may contain mistakes"
- [ ] REQ-093: Links to stored files expire after about an hour. If a file fails to load, the viewer shall ask for fresh links once and retry. If it still fails, it shall say so kindly and offer "Open the original" (for example, some browsers cannot play .mov video)
- [ ] REQ-094: A memory with no stored file (storage not set up, or saved before files were kept) shall still open and show its details, with a plain note that the original wasn't kept
- [ ] REQ-095: The viewer shall be usable with a keyboard and a screen reader: it takes focus when opened, returns focus to what opened it when closed, and every control has a label

### Settings, Export and Removal

- [ ] REQ-100: A Settings page, reachable from the sidebar, shall show where the user's information goes, let them download a copy of it, and let them remove all of it
- [ ] REQ-101: "Download everything" shall give one JSON file (`GET /api/account/export`) containing the profile, documents and what was read from them, tasks, drafts, and the notes and transcripts of memories, with links to the original files. It leaves out search data and internal ids, links expire after about an hour (and the file says so), and the response is marked `no-store` so nothing keeps a copy
- [ ] REQ-102: "Remove everything" (`POST /api/account/delete`) shall need the exact word DELETE, typed by the user and checked again by the server. It removes the stored files first; if any file cannot be removed, nothing at all is deleted and the user is asked to try again. Only then are the database rows removed, in one step. It is safe to repeat. Closing the sign-in account itself is done through Clerk's "Manage account"
- [ ] REQ-103: The page shall say plainly which service receives what (Google Gemini, Groq, Clerk, the database, file storage). For Gemini it shall follow the plan in use (`NEXT_PUBLIC_GEMINI_TIER`, free by default): on the free plan it says that, under Google's terms, what is sent can be used to improve Google's products and people may read it
- [ ] REQ-104: Neither the Settings page nor the landing page shall promise anything the service cannot guarantee (for example "we never share your data" or specific encryption claims)
- [ ] REQ-105: The page shall state exactly what the AI does and does not get: the date of passing is never sent to an AI service; in a letter the loved one's name is not sent either; the name and relationship are shared with the Companion and memorial chat so they can speak with care

### Fair Use Limits

- [ ] REQ-110: Each person shall have a per-minute and a per-day allowance for each AI-backed action, counted from `usage_events` rows so it holds across restarts and across the web app and the API. The allowances are: conversation messages 12 / 300, documents 5 / 30, memories 10 / 100, letter drafts 5 / 20, memory searches 30 / 600 and note edits 20 / 100 (the last two are internal and not shown to people)
- [ ] REQ-111: The check shall run before any AI is called, so a refused request costs no AI quota and saves nothing. A use counts even if the AI call then fails, which stops a retry loop from draining the quota. Reading things (lists, tasks, notifications, the dashboard) is never limited
- [ ] REQ-112: A refused request shall answer 429 with a `Retry-After` header and a calm message that says when the limit lifts and never blames the person. The conversation's daily message adds a gentle suggestion to reach out to someone they trust or a local support line (no phone numbers)
- [ ] REQ-113: The Companion and memorial chat call Gemini from the web app, so they count each message with the API (`POST /api/usage/consume`, kind `chat`) before calling Gemini. If the counter cannot be reached, times out (1.5 s) or fails, the message goes through: a counter problem never blocks someone from the Companion. A refused message appears in the chat as a gentle reply
- [ ] REQ-114: Settings shall show, under "Fair use", how much of each shown allowance was used in the last 24 hours (`GET /api/usage`)
- [ ] REQ-115: `USAGE_LIMITS_ENABLED` (default true) switches the limits off, and `USAGE_LIMIT_MULTIPLIER` (default 1.0) scales every allowance. Old usage records are removed as new ones are written, and "Remove everything" clears them without listing them

### Estate Insights

- [ ] REQ-120: `GET /api/estate/insights` shall look across all of the user's documents and report four things, worked out from data already extracted and saved. It shall not call an AI service or send anything new anywhere (`apps/api/app/services/estate_insights.py`)
- [ ] REQ-121: Ending dates: an important date whose label is about ending (expires, renews, lapses, matures, valid until, terminates, cancels) shall be reported when it is within 60 days, and remembered for a year after it passes. Dates that are not about something ending, are unreadable, or are far off are ignored. Dates coming up in 60 days also appear in the notification bell, and can be closed there
- [ ] REQ-122: Connections: a person or organisation named in two or more documents shall be listed with the documents it appears in. Names are compared without punctuation, capitals or company endings ("Acme Insurance, Inc." and "ACME insurance" are the same)
- [ ] REQ-123: Possible duplicates: documents shall be reported when their saved text is identical, or when they have the same type and the same file name once copy markers such as "(1)" or "- copy" are removed. Statements for different years shall not be reported as duplicates
- [ ] REQ-124: Papers that may be missing shall be suggested only once at least one document has been read: a will when none was uploaded, and a deed, a policy or a bank statement when another document mentions a property, policy or account but no document of that kind exists. Wording shall say "may" and never demand or alarm
- [ ] REQ-125: Suggestions about missing papers and possible duplicates can be closed ("Not needed", "They're different") and stay closed. They are stored with the existing notification dismissals under keys beginning `insight:`, so no new table is needed. The Estate page shows all four under "Worth a gentle look", and shows nothing when there is nothing to say

### Companion Context

- [ ] REQ-130: Memory mode: when a message to the Companion is about remembering (for example "I remember", "I miss", "used to", photos, stories), the Companion shall be given up to 3 of the person's saved memories most related to the message (found with the existing memory search), each trimmed to 300 characters. It is told to use at most one, only if it fits, to say it is something they saved, and never to add details that are not there. Other messages trigger no lookup
- [ ] REQ-131: Task awareness: only when a message is about practical matters, the Companion shall be given the titles of up to 3 open tasks (the dashboard's "next up"). It is told it may mention at most one, gently and only when distress is below 3, never as a demand or deadline. The rule that blocks task talk above distress 6 is unchanged and still enforced in code
- [ ] REQ-132: Both lookups shall be optional: if the person is signed out of the API, it errors or it takes more than 4 seconds, the reply is written without that context. The memorial chat uses the same memory lookup. Text taken from saved memories and tasks is stripped of line breaks, control characters, backticks and backslashes before it goes into a prompt
- [ ] REQ-133: The Settings page shall say that a few saved memories (only when the person talks about remembering) and the titles of a few open tasks (only when they ask about practical matters) are sent to Gemini

### Saved Conversations

- [ ] REQ-140: Keeping the Companion conversation shall be OFF until the person turns it on in Settings ("Keep my conversation"). The server enforces it: a request to save while it is off stores nothing and answers `saved: 0`
- [ ] REQ-141: When it is on, each exchange (the person's message and the Companion's reply) is saved (`POST /api/conversations/messages`, at most 4 messages of at most 4000 characters, roles `user` or `assistant`). For the Companion's replies only, the detected emotion, distress level and mode are saved too, so the page looks the same when reopened
- [ ] REQ-142: When the Companion page opens with saving on, the latest 50 saved messages are brought back after the greeting, and the detected-emotion indicator shows what was last detected. With saving off, nothing is shown and the conversation starts fresh. The page says whether the conversation is being kept, with a link to Settings
- [ ] REQ-143: Only the latest 500 saved messages are kept per person; older ones are removed as new ones are saved
- [ ] REQ-144: Turning saving off stops saving and hides what was saved but does not delete it, and Settings says so. "Delete what's saved" (with a confirmation) deletes every saved message and can be repeated
- [ ] REQ-145: Saved messages are included in "Download everything" (`conversations`) and removed, together with the person's choice, by "Remove everything" (reported as `removed.conversations`)
- [ ] REQ-146: Settings shall say that while saving is on, earlier messages are sent to Gemini again as the conversation continues

### Crisis Support

- [ ] REQ-150: The Companion shall add a gentle pointer to real support to its reply, in code and whatever the AI wrote, in two cases. When the person's message suggests they may harm themselves (checked with a word list, so it does not depend on the AI rating the message), the urgent note is added. When the AI rates distress at 9 or above without such words, the gentle note is added. Lower distress adds nothing
- [ ] REQ-151: When the urgent note is added, the distress level is raised to at least 9 and the mode is support. The note is never added twice to one reply, and what the AI wrote is never changed or removed
- [ ] REQ-152: The memorial chat shall do the same for messages that suggest self-harm: the urgent note is added to the reply, and the AI is told not to speak as the person they lost, not to encourage the person to join them, to stay brief and warm, and to encourage reaching out to someone they trust
- [ ] REQ-153: The notes name no phone numbers, because the right ones depend on where a person lives. They use no clinical wording and nothing that sounds like paperwork, and they live in one place (`apps/web/src/lib/companion-rules.ts`) so the owner can change the wording or add region-specific numbers there

### Finishing Touches

- [ ] REQ-160: On screens narrower than 1024px the sidebar shall become a menu that slides in from a button in the top bar, closes on Escape, on a tap outside and after moving to another page, and is labelled for screen readers. Page headers wrap instead of overflowing, and the notification panel never runs off the screen
- [ ] REQ-161: If a signed-in page fails to load, a calm screen shall say it is on the service's side, that everything saved is still there, and offer to try again or go back to the dashboard. No technical detail is shown. A quiet loading screen is shown while a page is prepared
- [ ] REQ-162: The Settings page shall say that recordings Groq can't take are sent to Gemini for a transcript and deleted from Google's file store right after
- [ ] REQ-163: The API shall have a Dockerfile that installs the pinned packages on Python 3.12, runs as an unprivileged user, applies database migrations before it starts, listens on `$PORT`, and has a health check on `/health`. Secrets and local data are kept out of the image
- [ ] REQ-164: Continuous integration (`.github/workflows/ci.yml`) shall run on every pull request: the API tests, a check that the migrations apply to an empty database, and the web unit tests, type check, lint and production build. It needs no real keys
- [ ] REQ-165: The README shall describe every feature, how to run, test and deploy both apps, and what to check by hand before real people use it
### Task Checklist

- [ ] REQ-040: The task list shall pre-populate with 8 default estate tasks, created once per user by the backend (`apps/api/app/services/task_service.py`, the only copy of the list)
- [ ] REQ-041: Additional tasks shall be added when documents are processed
- [ ] REQ-042: Tasks shall be filterable by timeline and category
- [ ] REQ-043: Tasks shall show a progress bar based on completion percentage
- [ ] REQ-044: Each task shall be expandable to show description and legal context
- [ ] REQ-045: Tasks shall be marked complete with a checkbox

### Feature: "Handle It For Me" Letter Drafter

Turns a task from "something to do" into a ready-to-send draft. Uses data already extracted from uploaded documents; no new paid APIs.

- [ ] REQ-060: Each task that involves contacting an institution (bank, insurer, utility, subscription, government office) shall show a "Handle it for me" action. In code this is the task categories financial, insurance, government, subscriptions, social_media and legal (the server reports it as `canDraft`)
- [ ] REQ-061: The action shall generate a draft letter or email using the task, its legalContext, and the entities, account/policy numbers, and dates extracted from the related document
- [ ] REQ-062: The draft shall use only facts found in the user's uploaded documents (and the task itself); any missing fact shall appear as a clearly marked placeholder (e.g. [ACCOUNT NUMBER]) and never be invented. The server enforces this: any long number or money amount in the AI's text that is not in the facts it was given is replaced with [CHECK THIS NUMBER] (amounts are compared as numbers, so "$250,000" matches "250,000.00"), and the user is told how many were marked
- [ ] REQ-069: The loved one's name and the date they passed are never sent to the AI. The AI writes [LOVED ONE'S NAME] and [DATE OF PASSING], and the server fills them in afterwards from the user's profile. If the user has not shared them, they stay as placeholders. The user may also pick a different document to take details from
- [ ] REQ-063: Each draft shall list its sources (document name and the fact used) so the user can verify them. The AI cites numbered facts, and only facts that were really supplied are shown; profile details are listed as coming from "Your profile"
- [ ] REQ-064: The user shall be able to edit the draft, copy it, save it as a PDF, and open it as a pre-filled email (mailto). "Save as PDF" opens the browser's print window, where "Save as PDF" is a choice; this needs no extra library and works for every language. The email link names no recipient, and the page warns when a letter is long enough that an email program may cut the link off
- [ ] REQ-065: Drafts shall use warm, plain language and the guidelines in `steering/ai-tone-guidelines.md`; no clinical wording
- [ ] REQ-066: Drafts shall be saved per task and scoped by user_id; regenerating shall replace the previous draft only after user confirmation (the server refuses with 409 unless `replace` is true, and a failed replacement keeps the old draft). A draft can be deleted, and deleting a document also deletes the drafts of its tasks
- [ ] REQ-067: Generation shall use Groq (`GROQ_CHAT_MODEL`) and go through a backend route; errors shall be shown in human language
- [ ] REQ-068: The user shall be able to mark the task complete directly after sending a draft

### Authentication & Security

- [ ] REQ-050: All routes shall require Clerk authentication
- [ ] REQ-051: User data shall be scoped by user_id — users cannot access other users' data
- [ ] REQ-052: File uploads shall be validated for type and size before processing. The type check looks at the file's actual leading bytes as well as its extension, so a renamed file is rejected
- [ ] REQ-054: Users shall be able to permanently delete any document (with the tasks generated from it) and any memory, including the stored file, after a confirmation step
- [ ] REQ-055: Calls to Gemini and Groq shall be retried a few times on rate-limit and temporary server errors before an error is shown
- [ ] REQ-056: Database tables shall be managed with Alembic migrations (`apps/api/migrations`). The first migration only creates missing tables, so it is safe on a database the app already created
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
└── api/              # Next.js API routes (proxies to FastAPI or direct Gemini)
```

### AI Pipeline

```
Document Upload
    ↓
File type detection (PDF vs image)
    ↓
Text extraction (pypdf OR Gemini vision)
    ↓
Groq structured extraction (JSON mode)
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
Implement `document_processor.py` with PDF and image text extraction, then Groq structured extraction.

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

### Task 8: Letter Drafter ("Handle It For Me")
Add a backend route that drafts a letter for a task from its source document data, a draft store scoped by user_id, and a task-card UI with edit, copy, PDF download, and mailto actions. Ensure document processing saves action items as task rows so the feature has tasks to act on (REQ-041).
