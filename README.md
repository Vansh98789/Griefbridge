<div align="center">

# 🕯️ GriefBridge

### *You don't have to navigate this alone.*

An AI companion for the heartbreak, and the paperwork, that follow a loss.

Built for **Kiroween 2026** · Category: **Frankenstein**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**[Features](docs/FEATURES.md)** · **[How it works](docs/ARCHITECTURE.md)** · **[Safety & privacy](docs/SAFETY-AND-PRIVACY.md)** · **[Built with Kiro](docs/BUILT-WITH-KIRO.md)** · **[Run it](docs/SETUP.md)** · **[Deploy](docs/DEPLOY.md)**

</div>

---

## The problem

When someone dies, the people left behind get two jobs at once.

- **The grief**, with very little support.
- **The paperwork**: probate, insurance claims, subscriptions, taxes, government offices. Wills, deeds and policies they have never read.

More than 3 million people died in the US in 2023 ([CDC](https://www.cdc.gov/mmwr/volumes/73/wr/mm7331a1.htm)). Behind each one is a family settling an estate while they grieve. Lawyers handle the paper, counselors handle the feelings, and nobody handles both.

## What GriefBridge does

It stitches four things into one calm place: grief support, estate automation, document intelligence and memory preservation.

| | Panel | In one line |
|---|---|---|
| 🤍 | **The Companion** | Reads your distress and adapts. Support comes first, and tasks only when you are ready. |
| 📋 | **Estate Intelligence** | Reads wills, policies and statements, then builds a checklist with real due dates. |
| ✉️ | **Handle It For Me** | Turns each task into a ready-to-send letter, using only facts from your own documents. |
| 📷 | **Memory Vault** | Photos, voices and videos, searchable. A memorial chat grounded in what was left behind. |

## What makes it different

- **It knows when to stop helping.** Above a certain distress level, the app will not mention tasks. This is enforced in code, not left to the AI.
- **It writes the letter, not just the to-do.** Drafts use only your documents, cite their sources, and flag any number they cannot verify.
- **It never pretends to be the person you lost.** The memorial chat finds what they left behind. It does not invent a voice.

## See it in two minutes

1. **Sign up** and tell it, if you like, who you lost.
2. **Estate:** upload a will or an insurance policy. Watch it become a checklist with due dates.
3. **Click "Handle it for me"** on a task. Read the letter, then see where each fact came from.
4. **Companion:** say "I don't know where to start", then ask a practical question. Notice how the tone changes.
5. **Vault:** add a memory and ask the memorial chat about it.

Details for each step are in [Features](docs/FEATURES.md).

## Built with Kiro

The project was built spec first. Kiro steering holds the grief-safe tone rules, hooks lint and review code as it is saved, and two custom agents check the AI's empathy and estate-law accuracy. See [Built with Kiro](docs/BUILT-WITH-KIRO.md), or open the [`.kiro`](.kiro) folder.

## Under the hood

Next.js · FastAPI · PostgreSQL · Clerk · Google Gemini · Groq. Everything runs on free tiers. See [How it works](docs/ARCHITECTURE.md).

## Try it yourself

- **Run it locally:** [docs/SETUP.md](docs/SETUP.md)
- **Host it for free:** [docs/DEPLOY.md](docs/DEPLOY.md)

---

<div align="center">

MIT License · Built with [Kiro](https://kiro.dev)

Grief resources: [What's Your Grief](https://whatsyourgrief.com) · [The Dinner Party](https://thedinnerparty.org)

</div>
