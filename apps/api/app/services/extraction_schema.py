"""
Extraction schema
-----------------
AI output is untrusted. This module turns whatever the model returned into data that always
matches what the frontend expects: known enum values, numbers that are really numbers, and
text of sensible length. Nothing here calls an AI.
"""

import math
from datetime import date, datetime, time
from typing import Any, Optional

VALID_CATEGORIES = {
    "financial", "legal", "government", "subscriptions", "social_media",
    "insurance", "property", "medical", "personal",
}
VALID_PRIORITIES = {"critical", "high", "medium", "low"}
VALID_TIMELINES = {"week1", "month1", "month3", "month6", "year1"}
VALID_DOCUMENT_TYPES = {
    "will", "insurance_policy", "bank_statement", "property_deed",
    "tax_return", "subscription", "other",
}
VALID_ENTITY_TYPES = {"person", "organization", "account", "property", "policy"}
VALID_MONEY_TYPES = {"asset", "liability", "insurance", "account"}
VALID_ANOMALY_TYPES = {"expiring_soon", "missing_document", "discrepancy", "urgent_action"}
VALID_ANOMALY_URGENCIES = {"critical", "high", "medium"}  # the UI has no style for "low"

MAX_TASKS_PER_DOCUMENT = 5
MAX_LIST_ITEMS = 50

EARLIEST_DATE = date(1900, 1, 1)
LATEST_DATE = date(2100, 12, 31)


def parse_iso_date(value: object) -> Optional[date]:
    """Reads "YYYY-MM-DD" (the start of a longer timestamp is fine). Returns None for anything
    else, and for dates outside a sensible range."""
    if not isinstance(value, str):
        return None
    try:
        parsed = date.fromisoformat(value.strip()[:10])
    except ValueError:
        return None
    return parsed if EARLIEST_DATE <= parsed <= LATEST_DATE else None


def clean_text(value: Any, limit: int) -> Optional[str]:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value[:limit] if value else None


def to_amount(value: Any) -> Optional[float]:
    """Parse a money amount like 250000, "250,000" or "$1,200.50". Returns None if unusable."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        stripped = value.strip().replace(",", "").lstrip("$€£").strip()
        try:
            number = float(stripped)
        except ValueError:
            return None
    else:
        return None
    return number if math.isfinite(number) and number >= 0 else None


def normalize_action_item(raw: Any) -> Optional[dict[str, Any]]:
    """Validate one AI-produced action item. Returns column values, or None if unusable."""
    if not isinstance(raw, dict):
        return None
    title = clean_text(raw.get("title"), 300)
    if not title:
        return None

    category = raw.get("category")
    priority = raw.get("priority")
    timeline = raw.get("timeline")
    # A deadline date only counts if the document stated one; it must be a real calendar date.
    due = parse_iso_date(raw.get("dueDate"))
    return {
        "title": title,
        "description": clean_text(raw.get("description"), 2000),
        "category": category if category in VALID_CATEGORIES else "personal",
        "priority": priority if priority in VALID_PRIORITIES else "medium",
        "timeline": timeline if timeline in VALID_TIMELINES else "month1",
        "legal_context": clean_text(raw.get("legalContext"), 2000),
        "due_date": datetime.combine(due, time.min) if due else None,
        "due_source": "document" if due else None,
    }


def _as_list(value: Any) -> list:
    return value[:MAX_LIST_ITEMS] if isinstance(value, list) else []


def _normalize_entity(raw: Any) -> Optional[dict[str, Any]]:
    if not isinstance(raw, dict):
        return None
    name = clean_text(raw.get("name"), 200)
    if not name:
        return None
    entity_type = raw.get("type")
    metadata = raw.get("metadata")
    return {
        "name": name,
        "type": entity_type if entity_type in VALID_ENTITY_TYPES else "organization",
        "value": clean_text(raw.get("value"), 200),
        "metadata": {
            str(k)[:50]: str(v)[:200]
            for k, v in (metadata.items() if isinstance(metadata, dict) else [])
        },
    }


def _normalize_date(raw: Any) -> Optional[dict[str, Any]]:
    if not isinstance(raw, dict):
        return None
    label = clean_text(raw.get("label"), 200)
    date = clean_text(raw.get("date"), 60)
    if not label or not date:
        return None
    urgency = raw.get("urgency")
    return {
        "label": label,
        "date": date,
        "urgency": urgency if urgency in VALID_PRIORITIES else "medium",
    }


def _normalize_money(raw: Any) -> Optional[dict[str, Any]]:
    if not isinstance(raw, dict):
        return None
    label = clean_text(raw.get("label"), 200)
    amount = to_amount(raw.get("amount"))
    money_type = raw.get("type")
    # An unknown type would be misfiled as an asset or debt in the totals, so drop the item.
    if not label or amount is None or money_type not in VALID_MONEY_TYPES:
        return None
    currency = clean_text(raw.get("currency"), 3)
    return {
        "label": label,
        "amount": amount,
        "currency": currency.upper() if currency and currency.isalpha() and len(currency) == 3 else "USD",
        "type": money_type,
    }


def _normalize_anomaly(raw: Any) -> Optional[dict[str, Any]]:
    if not isinstance(raw, dict):
        return None
    description = clean_text(raw.get("description"), 1000)
    if not description:
        return None
    anomaly_type = raw.get("type")
    urgency = raw.get("urgency")
    return {
        "type": anomaly_type if anomaly_type in VALID_ANOMALY_TYPES else "urgent_action",
        "description": description,
        "urgency": urgency if urgency in VALID_ANOMALY_URGENCIES else "medium",
        "suggestedAction": clean_text(raw.get("suggestedAction"), 1000) or "",
        "dismissed": False,
    }


def _normalize_action_item_for_display(raw: Any) -> Optional[dict[str, Any]]:
    fields = normalize_action_item(raw)
    if fields is None:
        return None
    return {
        "title": fields["title"],
        "description": fields["description"] or "",
        "category": fields["category"],
        "priority": fields["priority"],
        "timeline": fields["timeline"],
        "legalContext": fields["legal_context"],
        "dueDate": fields["due_date"].date().isoformat() if fields["due_date"] else None,
    }


def _keep(items: list, normalizer) -> list:
    return [n for n in (normalizer(item) for item in items) if n is not None]


def normalize_extracted_data(data: Any) -> dict[str, Any]:
    """Return a clean extraction result, whatever shape the model produced."""
    if not isinstance(data, dict):
        data = {}
    document_type = data.get("documentType")
    return {
        "documentType": document_type if document_type in VALID_DOCUMENT_TYPES else "other",
        "summary": clean_text(data.get("summary"), 1500) or "",
        "keyEntities": _keep(_as_list(data.get("keyEntities")), _normalize_entity),
        "importantDates": _keep(_as_list(data.get("importantDates")), _normalize_date),
        "monetaryValues": _keep(_as_list(data.get("monetaryValues")), _normalize_money),
        "actionItems": _keep(
            _as_list(data.get("actionItems"))[:MAX_TASKS_PER_DOCUMENT],
            _normalize_action_item_for_display,
        ),
        "anomalies": _keep(_as_list(data.get("anomalies")), _normalize_anomaly),
    }
