"""
Document Processor Service
--------------------------
Extracts text from PDFs (pypdf), Word .docx files (zip + XML), and scanned
images or scanned PDFs (Gemini vision), then uses Groq (free tier, JSON mode) to:
1. Classify the document type
2. Extract key entities, dates, monetary values
3. Generate prioritized action items
4. Flag anomalies (expiring policies, missing documents, etc.)
"""

import asyncio
import json
import os
import logging
import zipfile
import xml.etree.ElementTree as ET
from datetime import date
from pypdf import PdfReader
from app.services.extraction_schema import normalize_extracted_data
from app.services.gemini_client import gemini_generate, image_part
from app.services.groq_client import groq_json_completion

logger = logging.getLogger(__name__)

IMAGE_MIME_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

OCR_PROMPT = (
    "Please extract all text from this document. "
    "Return only the extracted text, preserving formatting."
)
# A PDF with less text than this is treated as a scan and read with Gemini vision.
MIN_PDF_TEXT_CHARS = 50
# Refuse to unpack a .docx whose main XML part expands beyond this (zip-bomb guard).
MAX_DOCX_XML_BYTES = 30 * 1024 * 1024
WORD_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

EXTRACTION_PROMPT = """You are an estate intelligence AI for GriefBridge — a platform that helps people navigate the death of a loved one.

You have been given the text of a document from their estate. Your job is to:
1. Identify what type of document this is
2. Extract all key information that would help the surviving family members
3. Generate specific, actionable tasks based on what you find
4. Flag any anomalies, expiring deadlines, or urgent items

Today's date: {today}

For "dueDate": use a date only when the document explicitly gives one for that action (for example "claim must be filed by 2026-12-15"). Never work out, estimate or guess a date, and never use today's date. If the document gives no such date, use null.

IMPORTANT: Respond ONLY with valid JSON matching this exact structure:
{{
  "documentType": "will|insurance_policy|bank_statement|property_deed|tax_return|subscription|other",
  "summary": "2-3 sentence plain English summary of what this document is and why it matters",
  "keyEntities": [
    {{
      "name": "entity name",
      "type": "person|organization|account|property|policy",
      "value": "account/policy number if present",
      "metadata": {{}}
    }}
  ],
  "importantDates": [
    {{
      "label": "what this date represents",
      "date": "YYYY-MM-DD or descriptive",
      "urgency": "critical|high|medium|low"
    }}
  ],
  "monetaryValues": [
    {{
      "label": "what this value represents",
      "amount": 0,
      "currency": "USD",
      "type": "asset|liability|insurance|account"
    }}
  ],
  "actionItems": [
    {{
      "title": "specific action title",
      "description": "detailed description of what needs to be done",
      "category": "financial|legal|government|subscriptions|social_media|insurance|property|medical|personal",
      "priority": "critical|high|medium|low",
      "timeline": "week1|month1|month3|month6|year1",
      "legalContext": "relevant legal information or deadline context",
      "dueDate": "YYYY-MM-DD if the document itself states a specific calendar deadline for this action, otherwise null"
    }}
  ],
  "anomalies": [
    {{
      "type": "expiring_soon|missing_document|discrepancy|urgent_action",
      "description": "clear description of the anomaly",
      "urgency": "critical|high|medium",
      "suggestedAction": "what should be done immediately"
    }}
  ]
}}

Document text:
{document_text}"""


def _read_pdf_text(file_path: str) -> str:
    reader = PdfReader(file_path)
    text_parts = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            text_parts.append(text)
    return "\n\n".join(text_parts)


def _read_docx_text(file_path: str) -> str:
    """Read paragraph text from a .docx (a zip archive containing word/document.xml)."""
    with zipfile.ZipFile(file_path) as archive:
        info = archive.getinfo("word/document.xml")
        if info.file_size > MAX_DOCX_XML_BYTES:
            raise ValueError("This Word document is too large to read.")
        with archive.open(info) as xml_file:
            root = ET.parse(xml_file).getroot()

    paragraphs = []
    for paragraph in root.iter(f"{WORD_NS}p"):
        parts = []
        for node in paragraph.iter():
            if node.tag == f"{WORD_NS}t" and node.text:
                parts.append(node.text)
            elif node.tag == f"{WORD_NS}tab":
                parts.append("\t")
        line = "".join(parts).strip()
        if line:
            paragraphs.append(line)
    return "\n".join(paragraphs)


async def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from a PDF. Scanned PDFs (no text layer) are read with Gemini vision."""
    try:
        text = await asyncio.to_thread(_read_pdf_text, file_path)
    except Exception as e:
        raise ValueError(f"Could not read this PDF: {e}") from e

    if len(text.strip()) >= MIN_PDF_TEXT_CHARS:
        return text

    # Likely a scanned PDF: let Gemini read the pages.
    with open(file_path, "rb") as f:
        pdf_bytes = f.read()
    return await gemini_generate(
        [image_part(pdf_bytes, "application/pdf"), OCR_PROMPT],
        max_output_tokens=8192,
    )


async def extract_text_from_docx(file_path: str) -> str:
    """Extract text from a Word (.docx) file."""
    try:
        return await asyncio.to_thread(_read_docx_text, file_path)
    except (zipfile.BadZipFile, KeyError, ET.ParseError) as e:
        raise ValueError("Could not read this Word document. Is it a valid .docx file?") from e


async def extract_text_from_image(file_path: str) -> str:
    """Use Gemini vision to extract text from an image document."""
    with open(file_path, "rb") as f:
        image_bytes = f.read()

    ext = os.path.splitext(file_path)[1].lower()
    mime = IMAGE_MIME_TYPES.get(ext, "image/png")

    return await gemini_generate(
        [image_part(image_bytes, mime), OCR_PROMPT],
        max_output_tokens=8192,
    )


async def process_document(file_path: str, file_name: str) -> dict:
    """
    Main pipeline: extract text → classify → extract entities → generate tasks.
    Returns a dict with extracted_data and raw_text.
    """
    # Step 1: Extract text
    ext = os.path.splitext(file_name)[1].lower()
    if ext == ".pdf":
        raw_text = await extract_text_from_pdf(file_path)
    elif ext == ".docx":
        raw_text = await extract_text_from_docx(file_path)
    elif ext in IMAGE_MIME_TYPES:
        raw_text = await extract_text_from_image(file_path)
    else:
        raise ValueError(f"File type {ext} is not supported.")

    if not raw_text or len(raw_text.strip()) < 50:
        raw_text = f"[Document: {file_name}] Could not extract sufficient text."

    # Truncate to stay within the model's context and Groq's free-tier token limits
    if len(raw_text) > 15000:
        raw_text = raw_text[:15000] + "\n[... document truncated ...]"

    # Step 2: AI extraction with Groq (errors such as a missing key or rate limit propagate
    # so the upload endpoint reports them instead of silently storing an empty result)
    prompt = EXTRACTION_PROMPT.format(
        today=date.today().isoformat(),
        document_text=raw_text,
    )

    raw_json = await groq_json_completion(prompt, max_tokens=4096, temperature=0.1)

    # Strip accidental markdown fences
    raw_json = raw_json.replace("```json", "").replace("```", "").strip()

    try:
        extracted = json.loads(raw_json)
    except json.JSONDecodeError:
        logger.warning("Extraction for %s returned invalid JSON: %.300s", file_name, raw_json)
        extracted = {
            "documentType": "other",
            "summary": f"Document '{file_name}' was uploaded but could not be fully parsed.",
            "keyEntities": [],
            "importantDates": [],
            "monetaryValues": [],
            "actionItems": [],
            "anomalies": [],
        }

    # Clean the AI output so the frontend always gets valid values
    extracted = normalize_extracted_data(extracted)
    if not extracted["summary"]:
        extracted["summary"] = f"Document '{file_name}' was uploaded but could not be fully summarized."

    return {
        "extracted_data": extracted,
        "raw_text": raw_text[:5000],
    }
