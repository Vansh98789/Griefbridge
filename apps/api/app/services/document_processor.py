"""
Document Processor Service
--------------------------
Extracts text from PDFs and images, then uses Gemini 1.5 Flash (free) to:
1. Classify the document type
2. Extract key entities, dates, monetary values
3. Generate prioritized action items
4. Flag anomalies (expiring policies, missing documents, etc.)
"""

import json
import os
import base64
import tempfile
from datetime import date
import google.generativeai as genai
from pypdf import PdfReader
from app.core.config import settings

genai.configure(api_key=settings.GEMINI_API_KEY)

EXTRACTION_PROMPT = """You are an estate intelligence AI for GriefBridge — a platform that helps people navigate the death of a loved one.

You have been given the text of a document from their estate. Your job is to:
1. Identify what type of document this is
2. Extract all key information that would help the surviving family members
3. Generate specific, actionable tasks based on what you find
4. Flag any anomalies, expiring deadlines, or urgent items

Today's date: {today}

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
      "legalContext": "relevant legal information or deadline context"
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


async def extract_text_from_pdf(file_path: str) -> str:
    """Extract all text from a PDF file."""
    try:
        reader = PdfReader(file_path)
        text_parts = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
        return "\n\n".join(text_parts)
    except Exception as e:
        return f"[Error extracting PDF text: {e}]"


async def extract_text_from_image(file_path: str) -> str:
    """Use Gemini Vision to extract text from an image document."""
    try:
        with open(file_path, "rb") as f:
            image_bytes = f.read()

        ext = os.path.splitext(file_path)[1].lower()
        mime = "image/jpeg" if ext in [".jpg", ".jpeg"] else "image/png"

        model = genai.GenerativeModel("gemini-1.5-flash")
        response = model.generate_content([
            {
                "mime_type": mime,
                "data": base64.b64encode(image_bytes).decode("utf-8"),
            },
            "Please extract all text from this document image. Return only the extracted text, preserving formatting.",
        ])
        return response.text or ""
    except Exception as e:
        return f"[Error extracting image text: {e}]"


async def process_document(file_path: str, file_name: str) -> dict:
    """
    Main pipeline: extract text → classify → extract entities → generate tasks.
    Returns a dict with extracted_data and raw_text.
    """
    # Step 1: Extract text
    ext = os.path.splitext(file_name)[1].lower()
    if ext == ".pdf":
        raw_text = await extract_text_from_pdf(file_path)
    elif ext in [".png", ".jpg", ".jpeg", ".webp"]:
        raw_text = await extract_text_from_image(file_path)
    else:
        raw_text = await extract_text_from_pdf(file_path)

    if not raw_text or len(raw_text) < 50:
        raw_text = f"[Document: {file_name}] Could not extract sufficient text."

    # Truncate to stay within Gemini context limits
    if len(raw_text) > 15000:
        raw_text = raw_text[:15000] + "\n[... document truncated ...]"

    # Step 2: AI extraction with Gemini
    prompt = EXTRACTION_PROMPT.format(
        today=date.today().isoformat(),
        document_text=raw_text,
    )

    model = genai.GenerativeModel(
        "gemini-1.5-flash",
        generation_config=genai.GenerationConfig(
            temperature=0.1,
            max_output_tokens=2000,
            response_mime_type="application/json",
        ),
    )

    response = model.generate_content(prompt)
    raw_json = response.text or "{}"

    # Strip accidental markdown fences
    raw_json = raw_json.replace("```json", "").replace("```", "").strip()

    try:
        extracted = json.loads(raw_json)
    except json.JSONDecodeError:
        extracted = {
            "documentType": "other",
            "summary": f"Document '{file_name}' was uploaded but could not be fully parsed.",
            "keyEntities": [],
            "importantDates": [],
            "monetaryValues": [],
            "actionItems": [],
            "anomalies": [],
        }

    return {
        "extracted_data": extracted,
        "raw_text": raw_text[:5000],
    }
