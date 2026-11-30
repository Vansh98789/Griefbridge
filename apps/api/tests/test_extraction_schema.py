from app.services.extraction_schema import normalize_action_item, normalize_extracted_data, to_amount


def test_non_dict_input_becomes_empty_valid_result():
    result = normalize_extracted_data(["not", "a", "dict"])
    assert result["documentType"] == "other"
    assert result["keyEntities"] == [] and result["anomalies"] == []


def test_unknown_document_type_falls_back_to_other():
    assert normalize_extracted_data({"documentType": "napkin"})["documentType"] == "other"


def test_anomaly_urgency_low_is_mapped_so_the_ui_cannot_crash():
    data = {"anomalies": [{"type": "weird", "description": "x", "urgency": "low"}]}
    anomaly = normalize_extracted_data(data)["anomalies"][0]
    assert anomaly["urgency"] == "medium"
    assert anomaly["type"] == "urgent_action"
    assert anomaly["dismissed"] is False


def test_anomaly_without_description_is_dropped():
    assert normalize_extracted_data({"anomalies": [{"type": "discrepancy"}]})["anomalies"] == []


def test_money_amounts_are_real_numbers():
    data = {"monetaryValues": [
        {"label": "House", "amount": "$1,250,000.50", "currency": "usd", "type": "asset"},
        {"label": "Loan", "amount": 5000, "type": "liability"},
        {"label": "Bad amount", "amount": "lots", "type": "asset"},
        {"label": "Bad type", "amount": 10, "type": "treasure"},
        {"label": "Negative", "amount": -5, "type": "asset"},
    ]}
    values = normalize_extracted_data(data)["monetaryValues"]
    assert [(v["label"], v["amount"], v["currency"]) for v in values] == [
        ("House", 1250000.5, "USD"),
        ("Loan", 5000.0, "USD"),
    ]


def test_to_amount_rejects_booleans_nan_and_text():
    assert to_amount(True) is None
    assert to_amount(float("nan")) is None
    assert to_amount(float("inf")) is None
    assert to_amount("12,000") == 12000.0
    assert to_amount(None) is None


def test_action_items_are_capped_and_sanitized():
    items = [{"title": f"Task {i}", "priority": "URGENT", "category": "nope", "timeline": "someday"}
             for i in range(9)]
    result = normalize_extracted_data({"actionItems": items})["actionItems"]
    assert len(result) == 5
    assert (result[0]["priority"], result[0]["category"], result[0]["timeline"]) == (
        "medium", "personal", "month1")


def test_normalize_action_item_drops_blank_and_non_dict():
    assert normalize_action_item("text") is None
    assert normalize_action_item({"title": "   "}) is None
    assert normalize_action_item({"title": "ok"})["title"] == "ok"


def test_entities_and_dates_are_cleaned():
    data = {
        "keyEntities": [{"name": "Anna", "type": "alien", "metadata": {"k": 5}}, {"type": "person"}],
        "importantDates": [{"label": "Expires", "date": "2027-01-01", "urgency": "???"}, {"label": "x"}],
    }
    result = normalize_extracted_data(data)
    assert result["keyEntities"] == [
        {"name": "Anna", "type": "organization", "value": None, "metadata": {"k": "5"}}]
    assert result["importantDates"] == [
        {"label": "Expires", "date": "2027-01-01", "urgency": "medium"}]
