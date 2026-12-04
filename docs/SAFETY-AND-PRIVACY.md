[Home](../README.md) · [Features](FEATURES.md) · [How it works](ARCHITECTURE.md) · **Safety & privacy** · [Built with Kiro](BUILT-WITH-KIRO.md) · [Run it](SETUP.md) · [Deploy](DEPLOY.md)

---

# Safety and privacy

People use this app in one of the hardest moments of their lives, so we made it careful on purpose.

## The AI is gentle, and honest about what it is

| Rule | How it is kept |
|---|---|
| Support first, tasks later | Distress above 6 allows no task talk. Task help only starts below 3. The app enforces this, not only the prompt. |
| Crisis support does not depend on the AI | A word list in code adds a short note pointing to someone they trust or a local support line at distress 9+ or when words suggest self-harm. |
| It never pretends to be the person you lost | The memorial chat answers from saved memories and is told not to speak as them. |
| Human language | No "deceased" or "bereavement period". The tone rules live in `.kiro/steering/ai-tone-guidelines.md`. |
| Calm errors | Technical errors are turned into plain, kind wording. |

## Letters are grounded in your documents

- The AI gets only numbered facts from your own document and must cite which it used.
- Any number it invents is replaced with `[CHECK THIS NUMBER]`.
- The loved one's name and date of passing are never sent to the AI.
- Dates and amounts come from an AI model, so check them against the original document.

## Your data

- **Sign-in** uses Clerk. The API checks the session token on the server and never trusts a user id sent by the browser.
- **Your data is yours alone.** Everything is scoped to your user id.
- **Original files** go to a private storage bucket and are shown through links that expire after an hour. Uploads are checked by size, extension and file header.
- **AI output is treated as untrusted.** It is cleaned and validated before it is saved.
- **Saved conversations are opt-in** and checked on the server.
- **Export or delete everything** from Settings.
- **The Settings page says plainly** which service receives what, including that the free Gemini plan lets Google use what is sent to improve its products.
- **Fair-use limits** per person protect the free AI quotas for everyone.

## Be careful with this

GriefBridge is not a lawyer, a counselor or a replacement for either. Its estate guidance is a starting point, and the app's own wording stays tentative ("may", "possibly"). Check legal deadlines with a professional.

---

Next: [Built with Kiro](BUILT-WITH-KIRO.md)
