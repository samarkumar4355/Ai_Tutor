"""Practice quiz generation using Gemini structured output."""
from __future__ import annotations

from typing import List, Optional
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.models.models import Document, DocumentChunk


class GeneratedQuestion(BaseModel):
    id: str = Field(description="Short question identifier like q1, q2.")
    question: str = Field(description="Clear, unambiguous question text.")
    options: List[str] = Field(description="Exactly 4 multiple-choice options.")
    correct_answer: str = Field(description="Must exactly match one of the 4 options.")
    explanation: str = Field(description="Concise explanation of why the answer is right and others are wrong.")
    source_hint: Optional[str] = Field(default=None, description="Document name or concept referenced.")


class GeneratedQuizPayload(BaseModel):
    title: str = Field(description="Short descriptive quiz title.")
    questions: List[GeneratedQuestion]


def generate_practice_quiz(
    db: Session,
    *,
    workspace_id: str,
    api_key: str,
    model: str,
    topic: str = "",
    document_ids: Optional[List[str]] = None,
    difficulty: str = "intermediate",
    question_count: int = 5,
) -> GeneratedQuizPayload:
    if not api_key:
        raise ValueError("Gemini API key is required to generate quizzes. Configure it in Settings.")

    chunk_query = (
        db.query(DocumentChunk, Document.name)
        .join(Document, DocumentChunk.document_id == Document.id)
        .filter(DocumentChunk.workspace_id == workspace_id)
    )
    if document_ids:
        chunk_query = chunk_query.filter(DocumentChunk.document_id.in_(document_ids))

    rows = chunk_query.limit(18).all()
    if not rows and not topic.strip():
        raise ValueError("Upload at least one document or enter a study topic to generate a quiz.")

    context_blocks = [f"[{doc_name}] {chunk.content}" for chunk, doc_name in rows]
    context_str = "\n\n---\n\n".join(context_blocks)[:16000]

    prompt = (
        f"Generate a {difficulty}-difficulty multiple-choice study quiz with exactly {question_count} questions.\n"
        f"{f'Focus topic: {topic.strip()}' if topic.strip() else ''}\n\n"
    )
    if context_str:
        prompt += f"Base the questions primarily on these study materials:\n\n{context_str}\n\n"
    prompt += (
        "Requirements:\n"
        "- Each question must have 4 plausible options.\n"
        "- `correct_answer` must be verbatim identical to one of the strings in `options`.\n"
        "- Include a clear pedagogical `explanation` for every question."
    )

    from google import genai

    client = genai.Client(api_key=api_key)
    fmt = {
        "type": "text",
        "mime_type": "application/json",
        "schema": GeneratedQuizPayload.model_json_schema(),
    }
    try:
        interaction = client.interactions.create(
            model=model,
            input=prompt,
            response_format=fmt,
            store=False,
        )
    except Exception as primary_exc:
        if "503" in str(primary_exc) and model != "gemini-3.5-flash-lite":
            interaction = client.interactions.create(
                model="gemini-3.5-flash-lite",
                input=prompt,
                response_format=fmt,
                store=False,
            )
        else:
            raise

    return GeneratedQuizPayload.model_validate_json(interaction.output_text)
