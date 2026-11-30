"""
Letter service
--------------
Writes a first draft of a letter or email for a task ("Handle It For Me").

The rules that matter most:

1. Only facts from the user's own document (and the task itself) go to the AI, as a numbered
   list. The AI is told never to invent anything and to mark every missing detail with a clear
   placeholder such as [ACCOUNT NUMBER].
2. The AI says which numbered facts it used. Only those are shown as sources, so the user can
   check them against their document.
3. The AI is not trusted. Any long number or money amount in the letter that does not appear in
   the facts it was given is replaced with [CHECK THIS NUMBER].
4. The loved one's name and the date they passed are NOT sent to the AI. The AI writes
   [LOVED ONE'S NAME] and [DATE OF PASSING], and this module fills them in afterwards from the
   user's profile.
5. Wording follows the tone guidelines: no "deceased", no "bereavement period".
"""

import json
import logging
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Any, Optional

from app.models.estate import ActionItem, EstateDocument
from app.services.groq_client import groq_json_completion

logger = logging.getLogger(__name__)

# Tasks in these categories involve contacting an institution (a bank, insurer, government
# office, subscription service, platform, or a legal office), so a letter makes sense for them.
LETTER_CATEGORIES = {"financial", "insurance", "government", "subscriptions", "social_media", "legal"}

MAX_SUBJECT = 200
MAX_BODY = 6000
MAX_FACTS = 60

GENERIC_ERROR = "We couldn't write the draft just now. Please try again in a moment."
CHECK_NUMBER = "[CHECK THIS NUMBER]"

NAME_TOKEN = "[LOVED ONE'S NAME]"
DATE_TOKEN = "[DATE OF PASSING]"
_NAME_PATTERN = re.compile(r"\[\s*LOVED\s+ONE['\u2019]?S?\s+(?:FULL\s+)?NAME\s*\]", re.IGNORECASE)
_DATE_PATTERN = re.compile(r"\[\s*DATE\s+OF\s+(?:PASSING|DEATH)\s*\]", re.IGNORECASE)
_PLACEHOLDER = re.compile(r"\[[A-Z][A-Z0-9 '\u2019\-/.,&]{1,60}\]")
_LONG_NUMBER = re.compile(r"\d{4,}")
# Numbers like 250,000 or 1,250.50. The pattern must end on a digit so a comma or full stop that
# ends a sentence is not swallowed.
_NUMBER_PATTERN = r"\d(?:[\d,]*\d)?(?:\.\d+)?"
_MONEY = re.compile(r"[$\u20ac\u00a3]\s?(" + _NUMBER_PATTERN + ")")
_NUMBER_TOKEN = re.compile(_NUMBER_PATTERN)


class DraftError(Exception):
    """The draft could not be written. The message is safe to show to the user."""


@dataclass
class GeneratedLetter:
    subject: str
    body: str
    sources: list[dict[str, str]] = field(default_factory=list)


@dataclass
class Fact:
    id: str
    text: str
    origin: str  # where it came from, shown to the user as the source


# ---------- facts ----------
def build_facts(task: ActionItem, document: Optional[EstateDocument]) -> list[Fact]:
    """The numbered list of everything the AI may use."""
    facts: list[Fact] = []

    def add(text: str, origin: str) -> None:
        if text.strip() and len(facts) < MAX_FACTS:
            facts.append(Fact(f"F{len(facts) + 1}", text.strip(), origin))

    if task.legal_context:
        add(f"About this task: {task.legal_context}", "The task checklist")

    data = document.extracted_data if document and isinstance(document.extracted_data, dict) else {}
    origin = document.file_name if document else ""
    if document:
        if data.get("summary"):
            add(f"Document summary: {data['summary']}", origin)
        for entity in data.get("keyEntities") or []:
            line = f"{entity.get('type', 'item').capitalize()}: {entity.get('name', '')}"
            if entity.get("value"):
                line += f" ({entity['value']})"
            add(line, origin)
        for item in data.get("importantDates") or []:
            add(f"{item.get('label', 'Date')}: {item.get('date', '')}", origin)
        for item in data.get("monetaryValues") or []:
            amount = item.get("amount")
            if isinstance(amount, (int, float)):
                add(f"{item.get('label', 'Amount')}: {amount:,.2f} {item.get('currency', 'USD')}", origin)
    return facts


# ---------- prompt ----------
PROMPT = """You are helping someone who is grieving write a short, kind and clear letter or email to an organization.

THE TASK
Title: {title}
What needs to happen: {description}

THE ONLY FACTS YOU MAY USE (each has an id):
{facts}

RULES
- Use ONLY the facts listed above. Never invent or guess names, numbers, dates, addresses or amounts.
- Anything else you need must be a clearly marked placeholder in capital letters inside square brackets, for example [ACCOUNT NUMBER], [POLICY NUMBER], [YOUR ADDRESS], [YOUR PHONE NUMBER], [INSTITUTION NAME] (use the organization's real name only if it is in the facts).
- Write the name of the person who passed away as exactly [LOVED ONE'S NAME] and the date they passed as exactly [DATE OF PASSING]. Write the sender's name as exactly [YOUR NAME]. Do not guess these.
- Never use the words "deceased", "decedent" or "departed". Say "passed away" plainly.
- Warm, calm, plain language. 120 to 220 words. Say clearly what is being asked. Do not give legal advice and do not promise outcomes.
- Start with "Dear [INSTITUTION NAME] team," (or the real name if known) and end with a short thank-you and "[YOUR NAME]".

Respond ONLY with valid JSON in this exact shape:
{{
  "subject": "a short email subject line",
  "body": "the full letter text, with line breaks written as \\n",
  "factsUsed": ["F1", "F3"]
}}
"factsUsed" must list the ids of the facts you actually used in the letter, and nothing else."""


def build_prompt(task: ActionItem, facts: list[Fact]) -> str:
    fact_lines = "\n".join(f"{f.id}: {f.text}" for f in facts) or "(no facts are available; use placeholders for every detail)"
    return PROMPT.format(
        title=task.title,
        description=task.description or "(no further detail)",
        facts=fact_lines,
    )


# ---------- checks on what the AI wrote ----------
def _number_tokens(text: str) -> set[str]:
    return {token.replace(",", "") for token in _NUMBER_TOKEN.findall(text)}


def _amount(token: str) -> Optional[float]:
    try:
        return float(token.replace(",", ""))
    except ValueError:
        return None


def scrub_unsupported_numbers(body: str, facts: list[Fact], task: ActionItem) -> tuple[str, int]:
    """Replaces long numbers and money amounts that are not in the supplied facts.

    Returns the cleaned text and how many replacements were made.
    """
    texts = [f.text for f in facts] + [task.title or "", task.description or ""]
    allowed_tokens: set[str] = set()
    line_digits: list[str] = []
    for text in texts:
        allowed_tokens |= _number_tokens(text)
        line_digits.append(re.sub(r"\D", "", text))

    def long_number_ok(run: str) -> bool:
        if run in allowed_tokens or any(run in token for token in allowed_tokens):
            return True
        return any(run in digits for digits in line_digits)  # e.g. 1234-5678 written as 12345678

    # Amounts are compared as numbers, so "$250,000" matches a fact written as "250,000.00".
    allowed_amounts = {value for value in map(_amount, allowed_tokens) if value is not None}
    flagged = 0

    def replace_money(match: re.Match) -> str:
        nonlocal flagged
        if _amount(match.group(1)) in allowed_amounts:
            return match.group(0)
        flagged += 1
        return CHECK_NUMBER

    def replace_long(match: re.Match) -> str:
        nonlocal flagged
        if long_number_ok(match.group(0)):
            return match.group(0)
        flagged += 1
        return CHECK_NUMBER

    body = _MONEY.sub(replace_money, body)
    body = _LONG_NUMBER.sub(replace_long, body)
    return body, flagged


def soften_wording(text: str) -> str:
    """The same wording rules the companion follows (steering/ai-tone-guidelines.md)."""

    def swap(word: str):
        return lambda m: word[:1].upper() + word[1:] if m.group(0)[:1].isupper() else word

    text = re.sub(r"\bthe deceased's\b", swap("their"), text, flags=re.IGNORECASE)
    text = re.sub(r"\bthe deceased\b", swap("my loved one"), text, flags=re.IGNORECASE)
    text = re.sub(r"\b(?:decedent|departed)\b", swap("my loved one"), text, flags=re.IGNORECASE)
    text = re.sub(r"\bdeceased\b", swap("late"), text, flags=re.IGNORECASE)
    return re.sub(r"\bbereavement period\b", "hard time", text, flags=re.IGNORECASE)


def long_date(day: date) -> str:
    return f"{day.strftime('%B')} {day.day}, {day.year}"


def fill_profile_tokens(
    text: str, loved_one_name: Optional[str], date_of_passing: Optional[date]
) -> tuple[str, list[dict[str, str]]]:
    """Fills in the name and date the user shared, and reports which were used."""
    used: list[dict[str, str]] = []
    if loved_one_name and _NAME_PATTERN.search(text):
        text = _NAME_PATTERN.sub(lambda _m: loved_one_name, text)
        used.append({"fact": f"Name: {loved_one_name}", "from": "Your profile"})
    else:
        text = _NAME_PATTERN.sub(NAME_TOKEN, text)
    if date_of_passing and _DATE_PATTERN.search(text):
        text = _DATE_PATTERN.sub(lambda _m: long_date(date_of_passing), text)
        used.append({"fact": f"Date they passed: {long_date(date_of_passing)}", "from": "Your profile"})
    else:
        text = _DATE_PATTERN.sub(DATE_TOKEN, text)
    return text, used


def find_placeholders(text: str) -> list[str]:
    """The distinct [PLACEHOLDERS] still in the text, in the order they appear."""
    seen: list[str] = []
    for match in _PLACEHOLDER.findall(text):
        if match not in seen:
            seen.append(match)
    return seen


def _parse(raw: str) -> dict[str, Any]:
    cleaned = raw.replace("```json", "").replace("```", "").strip()
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        raise DraftError(GENERIC_ERROR)
    if not isinstance(data, dict):
        raise DraftError(GENERIC_ERROR)
    return data


# ---------- the whole job ----------
async def generate_letter(
    task: ActionItem,
    document: Optional[EstateDocument],
    loved_one_name: Optional[str],
    date_of_passing: Optional[date],
) -> GeneratedLetter:
    facts = build_facts(task, document)
    try:
        raw = await groq_json_completion(build_prompt(task, facts), max_tokens=1500, temperature=0.3)
    except Exception as e:  # network, rate limit, missing key...
        logger.warning("Letter generation failed: %s", e)
        raise DraftError(GENERIC_ERROR)

    data = _parse(raw)
    subject = data.get("subject") if isinstance(data.get("subject"), str) else ""
    body = data.get("body") if isinstance(data.get("body"), str) else ""
    subject, body = subject.strip()[:MAX_SUBJECT], body.strip()[:MAX_BODY]
    if not body:
        raise DraftError(GENERIC_ERROR)
    subject = subject or f"Regarding: {task.title}"[:MAX_SUBJECT]

    # Which facts the AI says it used. Unknown ids are ignored.
    by_id = {fact.id: fact for fact in facts}
    cited = data.get("factsUsed") if isinstance(data.get("factsUsed"), list) else []
    sources: list[dict[str, str]] = []
    for fact_id in cited:
        fact = by_id.get(fact_id) if isinstance(fact_id, str) else None
        entry = {"fact": fact.text, "from": fact.origin} if fact else None
        if entry and entry not in sources:
            sources.append(entry)

    subject, _ = scrub_unsupported_numbers(subject, facts, task)
    body, _ = scrub_unsupported_numbers(body, facts, task)
    subject, body = soften_wording(subject), soften_wording(body)

    # Profile details are filled in here and never sent to the AI.
    subject, _ = fill_profile_tokens(subject, loved_one_name, date_of_passing)
    body, profile_used = fill_profile_tokens(body, loved_one_name, date_of_passing)

    return GeneratedLetter(subject, body, sources + profile_used)
