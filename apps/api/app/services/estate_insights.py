"""
Estate insights
---------------
Looks across everything the user has uploaded and points out what is worth a gentle look:
dates that are ending, people and organisations that show up in more than one document,
documents that may be the same one twice, and papers that other documents hint at but that
have not been uploaded.

Nothing here calls an AI. It only reads what was already extracted and saved, so it is cheap,
repeatable and easy to check. Wording is calm and says "may" and "possibly": these are
suggestions, never findings, and the person decides what matters.
"""
import hashlib
import re
from collections import Counter
from datetime import date
from typing import Any, Iterable, Optional

from app.models.estate import EstateDocument
from app.services.extraction_schema import parse_iso_date

# An ending date is "coming up" this many days ahead, and is still mentioned for a year after.
EXPIRY_SOON_DAYS = 60
EXPIRED_REMEMBERED_DAYS = 365

# Which dates are about something ending. A date labelled "Policy issued" says nothing about that.
EXPIRY_WORDS = re.compile(r"expir|renew|lapse|matur|valid (until|through|to)|terminat|cancel", re.I)

# Words that do not tell two organisations apart ("Acme Inc." and "ACME" are one).
NAME_FILLER = {"inc", "llc", "ltd", "co", "corp", "corporation", "company", "limited", "plc", "the"}
MIN_NAME_LENGTH = 3

# Text shorter than this is too little to call two documents the same.
MIN_TEXT_LENGTH = 80

MAX_CONNECTIONS = 12
MAX_VALUES_SHOWN = 3


# ---------- small helpers ----------
def friendly_date(day: date) -> str:
    return f"{day.strftime('%b')} {day.day}"


def _data(doc: EstateDocument) -> dict[str, Any]:
    return doc.extracted_data if isinstance(doc.extracted_data, dict) else {}


def _doc_type(doc: EstateDocument) -> str:
    return _data(doc).get("documentType") or doc.file_type or "other"


def _items(doc: EstateDocument, key: str) -> list[dict]:
    value = _data(doc).get(key)
    return [item for item in value if isinstance(item, dict)] if isinstance(value, list) else []


def normalize_name(name: str) -> str:
    """'Acme Insurance, Inc.' and 'ACME insurance' become the same text."""
    words = re.sub(r"[^a-z0-9]+", " ", name.lower()).split()
    return " ".join(word for word in words if word not in NAME_FILLER)


def _short_id(parts: Iterable[str]) -> str:
    return hashlib.sha1("|".join(sorted(parts)).encode()).hexdigest()[:16]


def _timing(days: int) -> str:
    if days == 0:
        return "today"
    if days == 1:
        return "tomorrow"
    if days > 1:
        return f"in {days} days"
    if days == -1:
        return "yesterday"
    return f"{-days} days ago"


# ---------- dates that are ending ----------
def expiring_dates(documents: list[EstateDocument], today: date) -> list[dict[str, Any]]:
    """Ending dates from the documents: coming up soon, or recently passed."""
    found: dict[tuple, dict[str, Any]] = {}
    for doc in documents:
        for item in _items(doc, "importantDates"):
            label = item.get("label")
            day = parse_iso_date(item.get("date"))
            if not isinstance(label, str) or not day or not EXPIRY_WORDS.search(label):
                continue
            days = (day - today).days
            if 0 <= days <= EXPIRY_SOON_DAYS:
                status = "soon"
            elif -EXPIRED_REMEMBERED_DAYS <= days < 0:
                status = "passed"
            else:
                continue
            found[(str(doc.id), label.strip().lower(), day)] = {
                "key": f"expiry:{doc.id}:{day.isoformat()}:{_short_id([label])}",
                "documentId": str(doc.id),
                "fileName": doc.file_name,
                "label": label.strip()[:200],
                "date": day.isoformat(),
                "daysLeft": days,
                "status": status,
                "message": f"{_timing(days).capitalize()} ({friendly_date(day)}), from {doc.file_name}.",
            }
    soon = sorted((i for i in found.values() if i["status"] == "soon"), key=lambda i: i["daysLeft"])
    passed = sorted((i for i in found.values() if i["status"] == "passed"), key=lambda i: -i["daysLeft"])
    return soon + passed


# ---------- people and organisations in several documents ----------
def connections(documents: list[EstateDocument]) -> list[dict[str, Any]]:
    """Names that appear in more than one document, most widely shared first."""
    groups: dict[str, dict[str, Any]] = {}
    for doc in documents:
        for entity in _items(doc, "keyEntities"):
            name = entity.get("name")
            if not isinstance(name, str):
                continue
            norm = normalize_name(name)
            if len(norm) < MIN_NAME_LENGTH:
                continue
            group = groups.setdefault(norm, {"names": Counter(), "types": Counter(), "docs": {}, "values": []})
            group["names"][name.strip()] += 1
            if isinstance(entity.get("type"), str):
                group["types"][entity["type"]] += 1
            group["docs"][str(doc.id)] = doc.file_name
            value = entity.get("value")
            if isinstance(value, str) and value.strip() and value.strip() not in group["values"]:
                group["values"].append(value.strip())

    shared = [g for g in groups.values() if len(g["docs"]) >= 2]
    shared.sort(key=lambda g: (-len(g["docs"]), g["names"].most_common(1)[0][0].lower()))
    return [
        {
            "name": g["names"].most_common(1)[0][0],
            "type": g["types"].most_common(1)[0][0] if g["types"] else "organization",
            "documents": [{"id": doc_id, "fileName": file_name} for doc_id, file_name in g["docs"].items()],
            "values": g["values"][:MAX_VALUES_SHOWN],
        }
        for g in shared[:MAX_CONNECTIONS]
    ]


# ---------- the same document twice ----------
def _file_stem(file_name: str) -> str:
    stem = re.sub(r"\.[a-z0-9]{2,5}$", "", file_name.strip().lower())
    previous = None
    while previous != stem:  # "policy - copy (2)" -> "policy"
        previous = stem
        stem = re.sub(r"[\s_\-]*(\(\d+\)|copy(\s*\d+)?)$", "", stem).strip()
    return re.sub(r"[\s_\-]+", " ", stem)


def _text_fingerprint(doc: EstateDocument) -> Optional[str]:
    text = re.sub(r"\s+", " ", (doc.raw_text or "").lower()).strip()
    return hashlib.sha1(text.encode()).hexdigest() if len(text) >= MIN_TEXT_LENGTH else None


def possible_duplicates(documents: list[EstateDocument]) -> list[dict[str, Any]]:
    """Documents that may be one document uploaded twice."""
    parent = {str(doc.id): str(doc.id) for doc in documents}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    reasons: dict[str, set[str]] = {}

    def link(a: EstateDocument, b: EstateDocument, reason: str) -> None:
        root_a, root_b = find(str(a.id)), find(str(b.id))
        merged = reasons.pop(root_a, set()) | reasons.pop(root_b, set()) | {reason}
        parent[root_b] = root_a
        reasons[root_a] = merged

    for i, first in enumerate(documents):
        for second in documents[i + 1:]:
            fp_first, fp_second = _text_fingerprint(first), _text_fingerprint(second)
            if fp_first and fp_first == fp_second:
                link(first, second, "the text is identical")
            elif _doc_type(first) == _doc_type(second) and _file_stem(first.file_name) == _file_stem(second.file_name):
                link(first, second, "the names match")

    clusters: dict[str, list[EstateDocument]] = {}
    for doc in documents:
        clusters.setdefault(find(str(doc.id)), []).append(doc)

    result = []
    for root, members in clusters.items():
        if len(members) < 2:
            continue
        ids = [str(doc.id) for doc in members]
        result.append({
            "key": f"duplicate:{_short_id(ids)}",
            "documents": [{"id": str(doc.id), "fileName": doc.file_name} for doc in members],
            "reason": " and ".join(sorted(reasons.get(root, {"the names match"}))),
        })
    return result


# ---------- papers that other documents hint at ----------
def possibly_missing(documents: list[EstateDocument]) -> list[dict[str, Any]]:
    """Papers worth looking for. Only offered once at least one document has been read."""
    processed = [doc for doc in documents if doc.processed]
    if not processed:
        return []
    types = {_doc_type(doc) for doc in processed}

    def mentioned(entity_type: str) -> list[str]:
        names: list[str] = []
        for doc in processed:
            for entity in _items(doc, "keyEntities"):
                name = entity.get("name")
                if entity.get("type") == entity_type and isinstance(name, str) and name.strip() not in names:
                    names.append(name.strip())
        return names

    missing: list[dict[str, Any]] = []
    if "will" not in types:
        missing.append({
            "key": "missing:will",
            "title": "A will",
            "body": "No will has been uploaded. If there is one, it is often the first thing an executor is asked for. "
                    "If there isn't, that is worth knowing too.",
        })
    properties = mentioned("property")
    if properties and "property_deed" not in types:
        missing.append({
            "key": "missing:deed",
            "title": "A property deed",
            "body": f"{', '.join(properties[:2])} is mentioned, but no deed has been uploaded.",
        })
    policies = mentioned("policy")
    if policies and "insurance_policy" not in types:
        missing.append({
            "key": "missing:policy",
            "title": "An insurance policy",
            "body": f"{', '.join(policies[:2])} is mentioned, but the policy itself has not been uploaded.",
        })
    accounts = mentioned("account")
    if accounts and "bank_statement" not in types:
        missing.append({
            "key": "missing:statement",
            "title": "A bank statement",
            "body": f"{', '.join(accounts[:2])} is mentioned, but no statement has been uploaded.",
        })
    return missing


# ---------- everything together ----------
def build_estate_insights(
    documents: list[EstateDocument], today: date, dismissed: set[str]
) -> dict[str, Any]:
    """The whole picture. Items the person closed are left out (they can be closed, not deleted)."""
    return {
        "expiring": expiring_dates(documents, today),
        "connections": connections(documents),
        "duplicates": [d for d in possible_duplicates(documents) if f"insight:{d['key']}" not in dismissed],
        "missing": [m for m in possibly_missing(documents) if f"insight:{m['key']}" not in dismissed],
    }
