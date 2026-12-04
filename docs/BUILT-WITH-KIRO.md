[Home](../README.md) · [Features](FEATURES.md) · [How it works](ARCHITECTURE.md) · [Safety & privacy](SAFETY-AND-PRIVACY.md) · **Built with Kiro** · [Run it](SETUP.md) · [Deploy](DEPLOY.md)

---

# Built with Kiro

Kiro shaped how this project was built, not just how fast. Everything below is in the repo under [`.kiro/`](../.kiro).

| Kiro feature | What we used it for | Where to look |
|---|---|---|
| **Spec** | Each panel was written down as requirements, design and tasks before it was built. This kept the work from drifting. | [`specs/griefbridge-core.md`](../.kiro/specs/griefbridge-core.md) |
| **Steering** (3 files) | Rules that apply to every Kiro response: project context and tech stack, the tone for grief, and the architecture. | [`steering/`](../.kiro/steering) |
| **Hooks** (3) | Lint on save, review each new file, and an empathy reminder when companion code is saved. | [`hooks/`](../.kiro/hooks) |
| **Custom agents** (2) | A companion reviewer that scores replies for empathy, and an estate-law analyzer that checks the extraction prompts. | [`agents/`](../.kiro/agents) |

## The idea we like most

The tone rules are written once, in [`ai-tone-guidelines.md`](../.kiro/steering/ai-tone-guidelines.md), and Kiro applies them to everything it writes for the companion. A human reviewer would have to remember them. The steering file does not forget.

It sets rules like these:

- Say "the person you lost", never "the deceased".
- At high distress, mention no tasks at all.
- Never open with "How are you feeling?".

## Hooks in plain terms

- **`lint-on-save`** runs the linter on every TypeScript file you save.
- **`review-new-file`** has Kiro check each new file against the project standards.
- **`ai-tone-check`** reminds Kiro of the empathy rules whenever companion or chat code changes.

## AI services

To keep the project free to run, it uses two free-tier providers: Google Gemini for conversation, vision and embeddings, and Groq for transcription and structured document reading.

---

Next: [Run it](SETUP.md)
