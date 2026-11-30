import pytest

from app.services import document_processor as dp
from tests.helpers import make_blank_pdf, make_docx, make_text_pdf


@pytest.fixture
def ocr_calls(monkeypatch):
    calls = []

    async def fake_generate(contents, **kwargs):
        calls.append(contents)
        return "OCR TEXT"

    monkeypatch.setattr(dp, "gemini_generate", fake_generate)
    return calls


async def test_docx_paragraphs_tables_and_tabs_are_read(tmp_path):
    path = tmp_path / "will.docx"
    path.write_bytes(make_docx(["Last Will and Testament", "I leave my house to Anna Smith."]))
    text = await dp.extract_text_from_docx(str(path))
    assert "Last Will and Testament" in text and "Anna Smith" in text
    assert "Cell A" in text and "tabbed" in text


@pytest.mark.parametrize(
    "content",
    [b"not a zip at all", make_docx(["x"], member="other.xml")],
    ids=["not-a-zip", "zip-without-document-xml"],
)
async def test_unreadable_docx_raises_value_error(tmp_path, content):
    path = tmp_path / "bad.docx"
    path.write_bytes(content)
    with pytest.raises(ValueError):
        await dp.extract_text_from_docx(str(path))


async def test_oversized_docx_xml_is_refused(tmp_path, monkeypatch):
    path = tmp_path / "big.docx"
    path.write_bytes(make_docx(["some text"]))
    monkeypatch.setattr(dp, "MAX_DOCX_XML_BYTES", 10)
    with pytest.raises(ValueError):
        await dp.extract_text_from_docx(str(path))


async def test_pdf_with_text_is_read_directly(tmp_path, ocr_calls):
    path = tmp_path / "policy.pdf"
    path.write_bytes(make_text_pdf("Policy number 12345 issued to John Doe on January first 2020"))
    text = await dp.extract_text_from_pdf(str(path))
    assert "Policy number 12345" in text
    assert ocr_calls == []  # Gemini was not needed


async def test_scanned_pdf_falls_back_to_vision(tmp_path, ocr_calls):
    path = tmp_path / "scan.pdf"
    path.write_bytes(make_blank_pdf())
    assert await dp.extract_text_from_pdf(str(path)) == "OCR TEXT"
    assert len(ocr_calls) == 1


async def test_corrupt_pdf_raises_instead_of_feeding_garbage_to_the_ai(tmp_path, ocr_calls):
    path = tmp_path / "bad.pdf"
    path.write_bytes(b"garbage")
    with pytest.raises(ValueError):
        await dp.extract_text_from_pdf(str(path))
    assert ocr_calls == []
