from datetime import date, timedelta
from types import SimpleNamespace

from app.services.estate_insights import (
    build_estate_insights,
    connections,
    expiring_dates,
    normalize_name,
    possible_duplicates,
    possibly_missing,
)
from tests.helpers import DOCX_MIME, make_docx

TODAY = date(2026, 11, 29)


def doc(name="a.pdf", doc_type="insurance_policy", processed=True, text="", entities=None, dates=None, id=None, data=None):
    extracted = data if data is not None else {
        "documentType": doc_type,
        "keyEntities": entities or [],
        "importantDates": dates or [],
    }
    return SimpleNamespace(
        id=id or name, file_name=name, file_type=doc_type, processed=processed,
        extracted_data=extracted, raw_text=text,
    )


def entity(name, kind="organization", value=None):
    return {"name": name, "type": kind, "value": value, "metadata": {}}


def when(days):
    return (TODAY + timedelta(days=days)).isoformat()


# ---------- dates that are ending ----------
def test_an_ending_date_coming_up_is_reported_with_calm_wording():
    [item] = expiring_dates([doc(dates=[{"label": "Policy expires", "date": when(12), "urgency": "high"}])], TODAY)
    assert item["status"] == "soon" and item["daysLeft"] == 12
    assert item["message"] == "In 12 days (Dec 11), from a.pdf."


def test_a_recently_passed_ending_date_is_kept_but_marked_passed():
    [item] = expiring_dates([doc(dates=[{"label": "Renewal date", "date": when(-5), "urgency": "high"}])], TODAY)
    assert item["status"] == "passed" and item["message"].startswith("5 days ago")


def test_dates_that_are_not_about_something_ending_are_ignored():
    dates = [
        {"label": "Policy issued", "date": when(10), "urgency": "low"},
        {"label": "Date of birth", "date": when(20), "urgency": "low"},
    ]
    assert expiring_dates([doc(dates=dates)], TODAY) == []


def test_far_off_long_gone_and_unreadable_dates_are_ignored():
    dates = [
        {"label": "Expires", "date": when(400), "urgency": "low"},
        {"label": "Expired", "date": when(-800), "urgency": "low"},
        {"label": "Expires", "date": "sometime in spring", "urgency": "low"},
        {"label": "Expires", "date": 12345, "urgency": "low"},
    ]
    assert expiring_dates([doc(dates=dates)], TODAY) == []


def test_soon_comes_first_soonest_first_then_passed_most_recent_first():
    dates = [
        {"label": "Expired A", "date": when(-30), "urgency": "low"},
        {"label": "Expires B", "date": when(40), "urgency": "low"},
        {"label": "Expired C", "date": when(-3), "urgency": "low"},
        {"label": "Expires D", "date": when(5), "urgency": "low"},
    ]
    labels = [i["label"] for i in expiring_dates([doc(dates=dates)], TODAY)]
    assert labels == ["Expires D", "Expires B", "Expired C", "Expired A"]


def test_the_same_date_listed_twice_is_reported_once():
    dates = [{"label": "Expires", "date": when(9), "urgency": "low"}] * 2
    assert len(expiring_dates([doc(dates=dates)], TODAY)) == 1


# ---------- shared names ----------
def test_a_name_in_two_documents_is_a_connection_even_if_written_differently():
    docs = [
        doc("policy.pdf", entities=[entity("Acme Insurance, Inc.", "organization", "Policy 123")]),
        doc("letter.pdf", entities=[entity("ACME insurance", "organization", "Claims line")]),
    ]
    [link] = connections(docs)
    assert link["name"] in {"Acme Insurance, Inc.", "ACME insurance"}
    assert {d["fileName"] for d in link["documents"]} == {"policy.pdf", "letter.pdf"}
    assert link["values"] == ["Policy 123", "Claims line"]


def test_names_in_only_one_document_or_too_short_are_not_connections():
    docs = [
        doc("a.pdf", entities=[entity("Only Here"), entity("Jo"), entity("Inc.")]),
        doc("b.pdf", entities=[entity("Jo"), entity("Inc.")]),
    ]
    assert connections(docs) == []


def test_a_name_repeated_inside_one_document_is_not_a_connection():
    assert connections([doc(entities=[entity("Margaret Hale", "person")] * 3)]) == []


def test_the_most_widely_shared_name_comes_first():
    docs = [
        doc("1.pdf", entities=[entity("Bank One"), entity("Ann Lee", "person")]),
        doc("2.pdf", entities=[entity("Bank One"), entity("Ann Lee", "person")]),
        doc("3.pdf", entities=[entity("Bank One")]),
    ]
    assert [c["name"] for c in connections(docs)] == ["Bank One", "Ann Lee"]


def test_names_are_compared_without_punctuation_or_company_endings():
    assert normalize_name("Acme Insurance, Inc.") == normalize_name("ACME  insurance") == "acme insurance"


# ---------- the same document twice ----------
LONG = "This policy covers the insured for the amounts listed in the schedule attached to it. " * 2


def test_identical_text_is_a_possible_duplicate():
    [group] = possible_duplicates([doc("one.pdf", text=LONG, id="1"), doc("two.pdf", text=LONG.upper(), id="2")])
    assert group["reason"] == "the text is identical"
    assert [d["id"] for d in group["documents"]] == ["1", "2"]


def test_the_same_name_with_a_copy_marker_and_the_same_type_is_a_possible_duplicate():
    docs = [doc("Policy.pdf", id="1"), doc("Policy (1).pdf", id="2"), doc("policy - copy.pdf", id="3")]
    [group] = possible_duplicates(docs)
    assert len(group["documents"]) == 3 and group["reason"] == "the names match"


def test_the_same_name_but_different_types_are_not_duplicates():
    assert possible_duplicates([doc("scan.pdf", "will", id="1"), doc("scan.pdf", "bank_statement", id="2")]) == []


def test_statements_for_different_years_are_not_duplicates():
    assert possible_duplicates([doc("statement-2024.pdf", id="1"), doc("statement-2025.pdf", id="2")]) == []


def test_very_short_text_is_not_enough_to_call_documents_the_same():
    assert possible_duplicates([doc("a.pdf", text="Hello", id="1"), doc("b.pdf", text="Hello", id="2")]) == []


def test_the_key_stays_the_same_whatever_order_the_documents_come_in():
    first = possible_duplicates([doc("P.pdf", id="1"), doc("P (1).pdf", id="2")])[0]["key"]
    second = possible_duplicates([doc("P (1).pdf", id="2"), doc("P.pdf", id="1")])[0]["key"]
    assert first == second


# ---------- papers that may be missing ----------
def test_nothing_is_suggested_before_any_document_has_been_read():
    assert possibly_missing([]) == []
    assert possibly_missing([doc(processed=False)]) == []


def test_a_will_is_suggested_when_none_was_uploaded_and_not_when_it_was():
    assert [m["key"] for m in possibly_missing([doc("policy.pdf")])] == ["missing:will"]
    assert possibly_missing([doc("will.pdf", "will")]) == []


def test_a_property_mentioned_without_a_deed_is_suggested():
    docs = [doc("will.pdf", "will", entities=[entity("12 Oak Street", "property")])]
    [item] = possibly_missing(docs)
    assert item["key"] == "missing:deed" and "12 Oak Street" in item["body"]
    docs.append(doc("deed.pdf", "property_deed"))
    assert possibly_missing(docs) == []


def test_policies_and_accounts_mentioned_without_the_paper_are_suggested():
    docs = [doc("will.pdf", "will", entities=[entity("Policy 88", "policy"), entity("Savings x4521", "account")])]
    assert {m["key"] for m in possibly_missing(docs)} == {"missing:policy", "missing:statement"}


def test_suggestions_are_worded_as_possibilities_not_demands():
    docs = [doc("will.pdf", "will", entities=[entity("12 Oak Street", "property"), entity("Policy 88", "policy")])]
    for item in possibly_missing(docs):
        body = item["body"].lower()
        assert not any(word in body for word in ("must", "overdue", "urgent", "failed", "required"))

# ---------- the whole picture ----------
def test_dismissed_suggestions_and_duplicates_are_left_out_but_dates_and_names_are_not():
    docs = [doc("P.pdf", id="1", entities=[entity("Acme")], dates=[{"label": "Expires", "date": when(5), "urgency": "low"}]),
            doc("P (1).pdf", id="2", entities=[entity("Acme")])]
    everything = build_estate_insights(docs, TODAY, set())
    assert [m["key"] for m in everything["missing"]] == ["missing:will"] and len(everything["duplicates"]) == 1
    dismissed = {"insight:missing:will", f"insight:{everything['duplicates'][0]['key']}"}
    filtered = build_estate_insights(docs, TODAY, dismissed)
    assert filtered["missing"] == [] and filtered["duplicates"] == []
    assert len(filtered["expiring"]) == 1 and len(filtered["connections"]) == 1


def test_malformed_extracted_data_never_breaks_the_insights():
    broken = [
        doc("a.pdf", data=None), doc("b.pdf", data="nonsense"),
        doc("c.pdf", data={"keyEntities": "x", "importantDates": [1, None, {"label": 3}]}),
        doc("d.pdf", data={"keyEntities": [{"name": 5}, "str"], "importantDates": {"a": 1}}),
    ]
    broken[0].extracted_data = None
    result = build_estate_insights(broken, TODAY, set())
    assert result["expiring"] == [] and result["connections"] == []


# ---------- the API ----------
def set_extraction(fake_ai, entities=None, dates=None, doc_type="insurance_policy"):
    fake_ai["state"]["extraction"]["documentType"] = doc_type
    fake_ai["state"]["extraction"]["keyEntities"] = entities or []
    fake_ai["state"]["extraction"]["importantDates"] = dates or []


async def upload(client, name, text="Policy"):
    response = await client.post("/api/estate/upload", files={"file": (name, make_docx([text]), DOCX_MIME)})
    assert response.status_code == 200
    return response.json()["document"]


async def test_insights_start_empty(client):
    body = (await client.get("/api/estate/insights")).json()
    assert body == {"expiring": [], "connections": [], "duplicates": [], "missing": []}


async def test_the_endpoint_finds_ending_dates_shared_names_and_missing_papers(client, fake_ai):
    soon = (date.today() + timedelta(days=10)).isoformat()
    set_extraction(
        fake_ai,
        entities=[{"name": "Acme Life", "type": "organization"}, {"name": "12 Oak St", "type": "property"}],
        dates=[{"label": "Policy expires", "date": soon, "urgency": "high"}],
    )
    await upload(client, "policy.docx", "First policy")
    await upload(client, "rider.docx", "Second policy")
    body = (await client.get("/api/estate/insights")).json()
    assert [e["label"] for e in body["expiring"]][:1] == ["Policy expires"]
    assert {c["name"] for c in body["connections"]} == {"Acme Life", "12 Oak St"}
    assert {m["key"] for m in body["missing"]} == {"missing:will", "missing:deed"}


async def test_the_users_own_date_is_used_when_it_is_close_to_the_servers(client, fake_ai):
    target = date.today() + timedelta(days=61)  # just outside the 60-day window from the server's today
    set_extraction(fake_ai, dates=[{"label": "Policy expires", "date": target.isoformat(), "urgency": "high"}])
    await upload(client, "policy.docx")
    assert (await client.get("/api/estate/insights")).json()["expiring"] == []
    ahead = (date.today() + timedelta(days=2)).isoformat()  # a person in a timezone ahead of the server
    body = (await client.get("/api/estate/insights", params={"today": ahead})).json()
    assert [e["status"] for e in body["expiring"]] == ["soon"]

async def test_a_suggestion_can_be_closed_and_stays_closed(client, fake_ai):
    set_extraction(fake_ai)
    await upload(client, "policy.docx")
    assert [m["key"] for m in (await client.get("/api/estate/insights")).json()["missing"]] == ["missing:will"]
    await client.post("/api/notifications/dismiss", json={"keys": ["insight:missing:will"]})
    assert (await client.get("/api/estate/insights")).json()["missing"] == []


async def test_the_same_file_uploaded_twice_is_flagged_as_a_possible_duplicate(client, fake_ai):
    set_extraction(fake_ai)
    await upload(client, "policy.docx", "Same words in this policy document, repeated so that it is long enough to compare. " * 2)
    await upload(client, "policy (1).docx", "Same words in this policy document, repeated so that it is long enough to compare. " * 2)
    [group] = (await client.get("/api/estate/insights")).json()["duplicates"]
    assert {d["fileName"] for d in group["documents"]} == {"policy.docx", "policy (1).docx"}


async def test_insights_belong_to_one_person(client, fake_ai, current_user):
    set_extraction(fake_ai)
    await upload(client, "policy.docx")
    current_user["id"] = "user_B"
    assert (await client.get("/api/estate/insights")).json()["missing"] == []


async def test_an_ending_date_soon_appears_in_the_bell_and_can_be_closed(client, fake_ai):
    soon = (date.today() + timedelta(days=10)).isoformat()
    set_extraction(fake_ai, dates=[{"label": "Policy expires", "date": soon, "urgency": "high"}])
    await upload(client, "policy.docx")
    bell = (await client.get("/api/notifications")).json()["notifications"]
    [expiry] = [n for n in bell if n["kind"] == "expiry"]
    assert expiry["severity"] == "gentle" and expiry["href"] == "/estate" and "Policy expires" in expiry["title"]
    await client.post("/api/notifications/dismiss", json={"keys": [expiry["key"]]})
    bell = (await client.get("/api/notifications")).json()["notifications"]
    assert not [n for n in bell if n["kind"] == "expiry"]


async def test_a_date_that_already_passed_does_not_go_in_the_bell(client, fake_ai):
    past = (date.today() - timedelta(days=3)).isoformat()
    set_extraction(fake_ai, dates=[{"label": "Policy expires", "date": past, "urgency": "high"}])
    await upload(client, "policy.docx")
    bell = (await client.get("/api/notifications")).json()["notifications"]
    assert not [n for n in bell if n["kind"] == "expiry"]
    assert (await client.get("/api/estate/insights")).json()["expiring"][0]["status"] == "passed"
