from datetime import date
from types import SimpleNamespace

import pytest

from app.services.letter_service import (
    CHECK_NUMBER,
    DATE_TOKEN,
    NAME_TOKEN,
    Fact,
    build_facts,
    fill_profile_tokens,
    find_placeholders,
    long_date,
    scrub_unsupported_numbers,
    soften_wording,
)


def task(**overrides):
    base = dict(title="File the claim", description="Contact the insurer.", legal_context=None, category="insurance")
    return SimpleNamespace(**{**base, **overrides})


def doc(**data):
    return SimpleNamespace(file_name="policy.pdf", extracted_data=data)


def facts(*texts):
    return [Fact(f"F{i + 1}", text, "policy.pdf") for i, text in enumerate(texts)]


# ---------- facts ----------
def test_facts_are_numbered_and_name_their_source():
    document = doc(
        summary="A life policy.",
        keyEntities=[{"type": "organization", "name": "Acme Life", "value": "POL-4471"}, {"type": "person", "name": "Anna"}],
        importantDates=[{"label": "Renewal", "date": "2027-01-01"}],
        monetaryValues=[{"label": "Benefit", "amount": 250000, "currency": "USD"}],
    )
    result = build_facts(task(legal_context="Claims take 30 days."), document)
    assert [f.id for f in result] == [f"F{i}" for i in range(1, 7)]
    assert result[0].text == "About this task: Claims take 30 days." and result[0].origin == "The task checklist"
    texts = [f.text for f in result]
    assert "Organization: Acme Life (POL-4471)" in texts and "Person: Anna" in texts
    assert "Renewal: 2027-01-01" in texts and "Benefit: 250,000.00 USD" in texts
    assert all(f.origin == "policy.pdf" for f in result[1:])


def test_a_task_without_a_document_has_only_its_own_context():
    assert build_facts(task(), None) == []
    assert [f.text for f in build_facts(task(legal_context="Call 1-800-772-1213."), None)] == [
        "About this task: Call 1-800-772-1213."]


# ---------- numbers the AI must not invent ----------
def test_numbers_from_the_facts_are_kept_and_invented_ones_are_marked():
    given = facts("Policy: POL-4471-9920", "Benefit: 250,000.00 USD")
    body = "Policy POL-4471-9920, benefit $250,000, but also account 99887766 and $9,999."
    cleaned, flagged = scrub_unsupported_numbers(body, given, task())
    assert "POL-4471-9920" in cleaned and "$250,000" in cleaned
    assert "99887766" not in cleaned and "$9,999" not in cleaned
    assert cleaned.count(CHECK_NUMBER) == 2 and flagged == 2


def test_an_account_number_written_without_dashes_still_matches():
    given = facts("Account: 1234-5678-9012")
    cleaned, flagged = scrub_unsupported_numbers("Account 123456789012, ending 9012.", given, task())
    assert cleaned == "Account 123456789012, ending 9012." and flagged == 0


def test_short_numbers_and_numbers_in_the_task_are_left_alone():
    cleaned, flagged = scrub_unsupported_numbers(
        "Within 30 days, on page 2, for claim 8841.", facts(), task(description="Claim 8841 must be answered."))
    assert cleaned == "Within 30 days, on page 2, for claim 8841." and flagged == 0


def test_a_year_that_is_not_in_the_facts_is_marked():
    cleaned, flagged = scrub_unsupported_numbers("Dated 2031.", facts("Renewal: 2027-01-01"), task())
    assert cleaned == f"Dated {CHECK_NUMBER}." and flagged == 1


# ---------- wording ----------
def test_clinical_words_are_replaced():
    out = soften_wording("The deceased's estate. Sorry for the loss of the deceased. A deceased account. Departed. Decedent.")
    for word in ("deceased", "decedent", "departed"):
        assert word not in out.lower()
    assert out.startswith("Their estate.") and "my loved one" in out and "A late account." in out


# ---------- profile details are filled in afterwards ----------
def test_name_and_date_are_filled_in_and_reported_as_coming_from_the_profile():
    text, used = fill_profile_tokens(
        f"About {NAME_TOKEN}, who passed away on {DATE_TOKEN}.", "Margaret Ann", date(2026, 10, 2))
    assert text == "About Margaret Ann, who passed away on October 2, 2026."
    assert used == [{"fact": "Name: Margaret Ann", "from": "Your profile"},
                    {"fact": "Date they passed: October 2, 2026", "from": "Your profile"}]


@pytest.mark.parametrize("token", ["[loved one's name]", "[LOVED ONES NAME]", "[ LOVED ONE\u2019S FULL NAME ]"])
def test_slightly_different_tokens_are_still_recognised(token):
    assert fill_profile_tokens(f"Re: {token}", "Margaret", None)[0] == "Re: Margaret"


def test_unknown_details_stay_as_clear_placeholders():
    text, used = fill_profile_tokens("About [loved one's name], who passed away on [date of death].", None, None)
    assert text == f"About {NAME_TOKEN}, who passed away on {DATE_TOKEN}." and used == []


def test_long_date_format():
    assert long_date(date(2026, 3, 5)) == "March 5, 2026"


def test_placeholders_are_listed_once_in_order():
    text = "Dear [INSTITUTION NAME] team, re [ACCOUNT NUMBER] and [ACCOUNT NUMBER]. [YOUR NAME] [your name] [CHECK THIS NUMBER]"
    assert find_placeholders(text) == ["[INSTITUTION NAME]", "[ACCOUNT NUMBER]", "[YOUR NAME]", "[CHECK THIS NUMBER]"]
    assert find_placeholders("No placeholders, just [lowercase] brackets and (parentheses).") == []
