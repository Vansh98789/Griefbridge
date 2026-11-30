import json
import re

import pytest

from app.services import letter_service
from app.services.letter_service import CHECK_NUMBER
from tests.helpers import DOCX_MIME, make_docx

POLICY = "POL-4471-9920"


@pytest.fixture
def letter_ai(monkeypatch):
    """Replaces the AI that writes letters. `state["reply"]` is what it returns (or raises)."""
    state = {"reply": None, "prompts": []}

    async def fake_completion(prompt, **kwargs):
        state["prompts"].append(prompt)
        reply = state["reply"]
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, str) else json.dumps(reply)

    monkeypatch.setattr(letter_service, "groq_json_completion", fake_completion)
    return state


def fact_ids(prompt: str) -> dict[str, str]:
    """{fact text: id} read back from the prompt that was sent."""
    return {text: fid for fid, text in re.findall(r"^(F\d+): (.*)$", prompt, flags=re.MULTILINE)}


def reply_citing(prompt: str, *needles: str, **overrides) -> dict:
    ids = fact_ids(prompt)
    cited = [fid for text, fid in ids.items() if any(n in text for n in needles)]
    reply = {
        "subject": "Claim for [LOVED ONE'S NAME]",
        "body": (
            f"Dear Acme Life Insurance team,\n\nI am writing about policy {POLICY} for [LOVED ONE'S NAME], "
            "who passed away on [DATE OF PASSING]. The benefit is $250,000. Please send the claim forms to "
            "[YOUR ADDRESS].\n\nThank you for your care.\n[YOUR NAME]"
        ),
        "factsUsed": cited,
    }
    return {**reply, **overrides}


async def make_insurance_task(client, fake_ai, **task_overrides):
    fake_ai["state"]["extraction"].update({
        "summary": "A life insurance policy with Acme Life.",
        "keyEntities": [{"name": "Acme Life Insurance", "type": "organization", "value": POLICY}],
        "monetaryValues": [{"label": "Death benefit", "amount": 250000, "currency": "USD", "type": "insurance"}],
        "importantDates": [{"label": "Policy renewal", "date": "2027-01-01", "urgency": "low"}],
    })
    item = {"title": "File the life insurance claim", "category": "insurance", "priority": "critical",
            "timeline": "week1", "legalContext": "Claims are usually decided within 30 days.", **task_overrides}
    fake_ai["state"]["extraction"]["actionItems"] = [item]
    upload = await client.post("/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy"]), DOCX_MIME)})
    assert upload.status_code == 200
    return upload.json()["tasks"][0], upload.json()["document"]


async def generate(client, task_id, **body):
    return await client.post(f"/api/estate/tasks/{task_id}/draft/generate", json=body)


async def default_task(client, title):
    tasks = (await client.get("/api/estate/tasks")).json()["tasks"]
    return next(t for t in tasks if t["title"] == title)


# ---------- which tasks get the button ----------
async def test_tasks_that_mean_contacting_an_institution_can_have_a_letter(client, fake_ai):
    defaults = [t for t in (await client.get("/api/estate/tasks")).json()["tasks"]]
    assert len(defaults) == 8 and all(t["canDraft"] for t in defaults)

    personal, _ = await make_insurance_task(client, fake_ai, category="personal")
    assert personal["canDraft"] is False


# ---------- writing a draft ----------
async def test_the_letter_uses_only_the_documents_facts_and_keeps_profile_details_from_the_ai(client, fake_ai, letter_ai):
    await client.put("/api/profile", json={"lovedOneName": "Margaret Ann", "relationship": "parent", "dateOfPassing": "2026-10-02"})
    task, document = await make_insurance_task(client, fake_ai)

    # the first call is the document extraction; the prompt for the letter is built next
    await _prime_and_generate(client, letter_ai, task["id"], POLICY, "250,000.00")
    prompt = letter_ai["prompts"][-1]

    assert POLICY in prompt and "250,000.00 USD" in prompt and "Acme Life Insurance" in prompt
    assert "Claims are usually decided within 30 days." in prompt
    for private in ("Margaret", "2026-10-02", "October 2, 2026"):
        assert private not in prompt  # the name and date never go to the AI
    assert "[LOVED ONE'S NAME]" in prompt and "Never use the words" in prompt


async def _prime_and_generate(client, letter_ai, task_id, *needles, **body):
    """Generate once to see the prompt, then answer it properly. Returns the final response."""
    letter_ai["reply"] = {"subject": "x", "body": "x", "factsUsed": []}
    first = await generate(client, task_id, **body)
    assert first.status_code == 200
    letter_ai["reply"] = reply_citing(letter_ai["prompts"][-1], *needles)
    return await generate(client, task_id, replace=True, **body)


async def test_the_draft_is_filled_in_checked_and_saved(client, fake_ai, letter_ai):
    await client.put("/api/profile", json={"lovedOneName": "Margaret Ann", "dateOfPassing": "2026-10-02"})
    task, document = await make_insurance_task(client, fake_ai)
    letter_ai["reply"] = {"subject": "x", "body": "x", "factsUsed": []}
    await generate(client, task["id"])
    prompt = letter_ai["prompts"][-1]

    letter_ai["reply"] = reply_citing(
        prompt, POLICY, "250,000.00",
        body=(f"Dear Acme Life team,\n\nPolicy {POLICY} for [LOVED ONE'S NAME], who passed away on "
              "[DATE OF PASSING]. Benefit $250,000. Also account 99887766 and an extra $9,999. The deceased had "
              "no other policy.\n\n[YOUR NAME]"),
        factsUsed=[*reply_citing(prompt, POLICY, "250,000.00")["factsUsed"], "F99", 7, None],
    )
    response = await generate(client, task["id"], replace=True)
    draft = response.json()["draft"]

    assert response.status_code == 200
    assert "Margaret Ann" in draft["body"] and "October 2, 2026" in draft["body"] and "Margaret Ann" in draft["subject"]
    assert "[LOVED ONE'S NAME]" not in draft["body"]
    assert POLICY in draft["body"] and "$250,000" in draft["body"]  # facts that were supplied survive
    assert "99887766" not in draft["body"] and "$9,999" not in draft["body"]  # invented ones do not
    assert draft["flaggedNumbers"] == 2 and CHECK_NUMBER in draft["placeholders"]
    assert "deceased" not in draft["body"].lower() and "no other policy" in draft["body"]
    assert "[YOUR NAME]" in draft["placeholders"] and "[YOUR ADDRESS]" not in draft["placeholders"]

    sources = {(s["fact"], s["from"]) for s in draft["sources"]}
    assert (f"Organization: Acme Life Insurance ({POLICY})", "policy.docx") in sources
    assert ("Death benefit: 250,000.00 USD", "policy.docx") in sources
    assert ("Name: Margaret Ann", "Your profile") in sources
    assert ("Date they passed: October 2, 2026", "Your profile") in sources
    assert len(draft["sources"]) == len(sources)  # no repeats, and the made-up ids are ignored
    assert draft["documentId"] == document["id"]

    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json()["draft"] == draft


async def test_without_a_profile_the_name_and_date_stay_as_placeholders(client, fake_ai, letter_ai):
    task, _ = await make_insurance_task(client, fake_ai)
    draft = (await _prime_and_generate(client, letter_ai, task["id"], POLICY)).json()["draft"]
    assert "[LOVED ONE'S NAME]" in draft["body"] and "[DATE OF PASSING]" in draft["body"]
    assert {"[LOVED ONE'S NAME]", "[DATE OF PASSING]", "[YOUR NAME]"} <= set(draft["placeholders"])


async def test_a_default_task_with_no_document_is_written_with_placeholders(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "Notice for [INSTITUTION NAME]", "body": "Dear [INSTITUTION NAME] team,\n\n[YOUR NAME]",
                          "factsUsed": []}
    draft = (await generate(client, task["id"])).json()["draft"]
    assert "Send a certified copy of the death certificate to each bureau." in letter_ai["prompts"][-1]
    assert draft["documentId"] is None and draft["placeholders"][0] == "[INSTITUTION NAME]"


async def test_a_document_can_be_chosen_for_a_task_that_has_none(client, fake_ai, letter_ai):
    _, document = await make_insurance_task(client, fake_ai)
    task = await default_task(client, "Cancel or transfer subscriptions")
    letter_ai["reply"] = {"subject": "s", "body": "Dear team,\n[YOUR NAME]", "factsUsed": []}
    draft = (await generate(client, task["id"], documentId=document["id"])).json()["draft"]
    assert POLICY in letter_ai["prompts"][-1] and draft["documentId"] == document["id"]


# ---------- replacing and editing ----------
async def test_a_draft_is_only_replaced_after_confirmation(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "First", "body": "First version [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])

    letter_ai["reply"] = {"subject": "Second", "body": "Second version [YOUR NAME]", "factsUsed": []}
    refused = await generate(client, task["id"])
    assert refused.status_code == 409 and "replace" in refused.json()["detail"].lower()
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json()["draft"]["subject"] == "First"
    assert len(letter_ai["prompts"]) == 1  # the AI was not even asked

    replaced = await generate(client, task["id"], replace=True)
    assert replaced.json()["draft"]["subject"] == "Second"


async def test_edits_are_saved_and_placeholders_follow_them(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "Notice", "body": "Dear [INSTITUTION NAME],\n[YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])

    saved = await client.put(f"/api/estate/tasks/{task['id']}/draft",
                             json={"subject": "  My own subject  ", "body": "Dear Equifax,\nSincerely, [YOUR NAME]"})
    draft = saved.json()["draft"]
    assert saved.status_code == 200 and draft["subject"] == "My own subject"
    assert draft["placeholders"] == ["[YOUR NAME]"]  # [INSTITUTION NAME] was filled in by the user
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json()["draft"]["body"].startswith("Dear Equifax")


async def test_saving_needs_an_existing_draft_and_a_body(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    assert (await client.put(f"/api/estate/tasks/{task['id']}/draft", json={"subject": "s", "body": "b"})).status_code == 404
    letter_ai["reply"] = {"subject": "s", "body": "b [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])
    assert (await client.put(f"/api/estate/tasks/{task['id']}/draft", json={"subject": "s", "body": ""})).status_code == 422
    assert (await client.put(f"/api/estate/tasks/{task['id']}/draft", json={"subject": "s" * 201, "body": "b"})).status_code == 422


async def test_a_draft_can_be_deleted(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "s", "body": "b [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])
    assert (await client.delete(f"/api/estate/tasks/{task['id']}/draft")).status_code == 200
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json() == {"draft": None}
    assert (await client.delete(f"/api/estate/tasks/{task['id']}/draft")).status_code == 200  # nothing to delete is fine


# ---------- when the AI fails ----------
@pytest.mark.parametrize(
    "reply",
    [RuntimeError("Groq API error 429: rate limit secret-details"), "this is not json", "[1, 2]",
     {"subject": "s", "body": "   ", "factsUsed": []}, {"subject": "s"}],
    ids=["ai-down", "not-json", "wrong-shape", "empty-body", "no-body"],
)
async def test_a_failed_draft_gives_a_calm_message_and_saves_nothing(client, letter_ai, reply):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = reply
    response = await generate(client, task["id"])
    assert response.status_code == 502
    assert response.json()["detail"] == "We couldn't write the draft just now. Please try again in a moment."
    assert "secret-details" not in response.text
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json() == {"draft": None}


async def test_a_failed_replacement_keeps_the_old_draft(client, letter_ai):
    task = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "Keep me", "body": "Original [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])
    letter_ai["reply"] = RuntimeError("down")
    assert (await generate(client, task["id"], replace=True)).status_code == 502
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json()["draft"]["subject"] == "Keep me"


# ---------- input and ownership ----------
async def test_input_is_validated(client, fake_ai, letter_ai):
    personal, _ = await make_insurance_task(client, fake_ai, category="personal")
    refused = await generate(client, personal["id"])
    assert refused.status_code == 400 and "doesn't need a letter" in refused.json()["detail"]

    task = await default_task(client, "Notify credit bureaus")
    assert (await generate(client, "not-a-uuid")).status_code == 400
    assert (await generate(client, "00000000-0000-0000-0000-000000000000")).status_code == 404
    assert (await generate(client, task["id"], replace="yes")).status_code == 422
    assert (await generate(client, task["id"], documentId="nonsense")).status_code == 422
    assert (await generate(client, task["id"], documentId="00000000-0000-0000-0000-000000000000")).status_code == 404
    assert (await client.get("/api/estate/tasks/not-a-uuid/draft")).status_code == 400


async def test_users_cannot_reach_each_others_drafts_or_documents(client, fake_ai, letter_ai, current_user):
    task, document = await make_insurance_task(client, fake_ai)
    letter_ai["reply"] = {"subject": "s", "body": "b [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])

    current_user["id"] = "user_B"
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).status_code == 404
    assert (await generate(client, task["id"], replace=True)).status_code == 404
    assert (await client.put(f"/api/estate/tasks/{task['id']}/draft", json={"subject": "s", "body": "b"})).status_code == 404
    assert (await client.delete(f"/api/estate/tasks/{task['id']}/draft")).status_code == 404

    own = await default_task(client, "Notify credit bureaus")
    letter_ai["reply"] = {"subject": "s", "body": "b [YOUR NAME]", "factsUsed": []}
    # B must not be able to use A's document as a source
    assert (await generate(client, own["id"], documentId=document["id"])).status_code == 404

    current_user["id"] = "user_A"
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).json()["draft"]["subject"] == "s"


async def test_deleting_a_document_also_removes_its_drafts(client, fake_ai, letter_ai):
    task, document = await make_insurance_task(client, fake_ai)
    letter_ai["reply"] = {"subject": "s", "body": "b [YOUR NAME]", "factsUsed": []}
    await generate(client, task["id"])
    assert (await client.delete(f"/api/estate/documents/{document['id']}")).status_code == 200
    assert (await client.get(f"/api/estate/tasks/{task['id']}/draft")).status_code == 404  # task and draft are gone
