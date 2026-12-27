"""Health report reading: Sarvam Document AI + Sarvam 105B.

Document AI (Sarvam Vision) reads a lab report or doctor's note, keeping its
tables, in English or any Indian language. Sarvam 105B then picks out what
matters for exercise and food. Nothing is stored: the file lives only for the
length of the request.
"""
import html
import re
import time

from .client import get_client
from .llm import _structured

MAX_REPORT_BYTES = 10 * 1024 * 1024
REPORT_TYPES = {"application/pdf": "report.pdf", "image/jpeg": "report.jpg",
                "image/png": "report.png", "image/webp": "report.webp"}
DONE = {"completed", "partially_completed", "failed", "rejected"}


def _block_text(text: str) -> str:
    """Turn Document AI's HTML table blocks into plain 'a | b | c' rows."""
    text = re.sub(r"</tr>", "\n", text)
    text = re.sub(r"</t[dh]>", " | ", text)
    text = re.sub(r"<[^>]+>", "", text)
    lines = (line.strip().removesuffix("|").strip() for line in html.unescape(text).splitlines())
    return "\n".join(line for line in lines if line)


def read_document(data: bytes, mime: str, language: str = "en-IN", timeout_s: float = 60) -> str:
    """Run a Document AI parse job and return the document's text in reading order."""
    if mime not in REPORT_TYPES:
        raise ValueError("Upload a PDF, JPG, PNG or WebP report.")
    client = get_client()
    job = client.doc_ai.parse(file=[(REPORT_TYPES[mime], data, mime)], language=language)
    start = time.time()
    while True:
        status = client.doc_ai.get_status(job.job_id)
        if status.status in DONE:
            break
        if time.time() - start > timeout_s:
            raise RuntimeError("Reading the report took too long. Try a clearer photo or a smaller PDF.")
        time.sleep(1.5)
    if status.status in ("failed", "rejected"):
        raise RuntimeError("Document AI could not read that file. Try a clearer photo.")
    result = client.doc_ai.get_results(job.job_id)
    blocks = []
    for doc in result.documents or []:
        for page in doc.pages or []:
            for b in sorted(page.blocks or [], key=lambda b: b.reading_order or 0):
                if b.text:
                    blocks.append(_block_text(b.text))
    text = "\n".join(t for t in blocks if t)
    if not text.strip():
        raise ValueError("No text found in that file.")
    return text


_FINDINGS_SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["is_health_report", "findings"],
    "properties": {
        "is_health_report": {"type": "boolean"},
        "findings": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["test", "value", "status", "meaning"],
            "properties": {
                "test": {"type": "string"},
                "value": {"type": "string"},
                "status": {"type": "string", "enum": ["low", "high", "normal", "note"]},
                "meaning": {"type": "string"},
            }}},
    },
}

_ADVICE_SCHEMA = {
    "type": "object", "additionalProperties": False,
    "required": ["exercise_notes", "diet_notes", "plan_constraints", "summary"],
    "properties": {
        "exercise_notes": {"type": "array", "items": {"type": "string"}},
        "diet_notes": {"type": "array", "items": {"type": "string"}},
        "plan_constraints": {"type": "string"},
        "summary": {"type": "string"},
    },
}

# Sarvam 105B returns empty arrays when asked for everything in one schema,
# so findings and advice are two smaller calls that run in parallel.
FINDINGS_SYSTEM = (
    "List every test result and every doctor's note from this health report as findings, one item "
    "each, in order, normal ones too: test name, value with unit, status (low, high or normal against "
    "the reference range, or note for doctor's notes), and one plain-English line on what it means for "
    "exercise or food. Do not diagnose. If the text is not a health report, set is_health_report false "
    "and findings empty."
)

ADVICE_SYSTEM = (
    "You help a fitness coach use a lab report or doctor's note. You are not a doctor and never "
    "diagnose. exercise_notes: up to 4 short, practical workout rules (for example avoid heavy "
    "straining with high blood pressure, low impact with knee arthritis). diet_notes: up to 3 short "
    "food tips using common Indian foods. plan_constraints: one line a workout planner must follow, "
    "like 'high BP: no heavy lifting or breath holding; knee osteoarthritis: low impact only', or an "
    "empty string if nothing matters. summary: two warm sentences a coach would say about it, ending "
    "with a reminder to follow the doctor's advice."
)


def _until(fn, ok, tries: int = 3):
    """Call fn until ok(result); Sarvam 105B sometimes returns empty arrays for this task."""
    result = None
    for _ in range(tries):
        result = fn()
        if ok(result):
            break
    return result


def analyze_report(text: str) -> dict:
    """Pick out what a report means for exercise and food, in plain English."""
    from concurrent.futures import ThreadPoolExecutor
    user = "REPORT:\n" + text[:6000]
    find = lambda: _structured(FINDINGS_SYSTEM, user, _FINDINGS_SCHEMA, "report_findings",  # noqa: E731
                               max_tokens=3000, effort="medium")
    advise = lambda: _structured(ADVICE_SYSTEM, user, _ADVICE_SCHEMA, "report_advice", max_tokens=1500)  # noqa: E731
    with ThreadPoolExecutor(2) as pool:
        f = pool.submit(_until, find, lambda r: bool(r["findings"]))
        a = pool.submit(_until, advise, lambda r: bool(r["exercise_notes"] and r["summary"]))
        found, advice = f.result(), a.result()
    if not found["findings"]:
        return {"is_health_report": False, "findings": [], "exercise_notes": [], "diet_notes": [],
                "plan_constraints": "", "summary": ""}
    return {"is_health_report": True, "findings": found["findings"][:12],
            "exercise_notes": advice["exercise_notes"][:4], "diet_notes": advice["diet_notes"][:3],
            "plan_constraints": advice["plan_constraints"][:300], "summary": advice["summary"]}
