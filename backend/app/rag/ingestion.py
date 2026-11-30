"""Document extraction, structure-aware chunking, and embedding generation."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional, Tuple

import pymupdf
from docx import Document as DocxDocument
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import Document, DocumentChunk, utcnow
from app.services.settings_service import get_runtime_config


@dataclass
class ExtractedSection:
    text: str
    page_number: Optional[int] = None
    section_title: Optional[str] = None


@dataclass
class ChunkPayload:
    content: str
    page_number: Optional[int]
    section_title: Optional[str]
    token_count: int


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4)


def extract_sections(file_path: Path, file_type: str) -> Tuple[List[ExtractedSection], int]:
    """Extract text sections with page/heading metadata. Returns (sections, page_count)."""
    ft = file_type.lower().lstrip(".")

    if ft == "pdf":
        sections: List[ExtractedSection] = []
        with pymupdf.open(str(file_path)) as doc:
            page_count = len(doc)
            for idx, page in enumerate(doc):
                text = page.get_text("text").strip()
                if text:
                    first_line = next((ln.strip() for ln in text.splitlines() if ln.strip()), None)
                    title = first_line[:100] if first_line and len(first_line) <= 100 else None
                    sections.append(ExtractedSection(text=text, page_number=idx + 1, section_title=title))
        return sections, page_count

    if ft == "docx":
        doc = DocxDocument(str(file_path))
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        full_text = "\n\n".join(paragraphs)
        return ([ExtractedSection(text=full_text, page_number=1, section_title=paragraphs[0][:100] if paragraphs else None)] if full_text else []), 1

    # txt, md, csv, json, note
    raw = file_path.read_text(encoding="utf-8", errors="replace").strip()
    if not raw:
        return [], 1

    if ft in ("md", "note"):
        return _split_markdown_sections(raw), 1

    return [ExtractedSection(text=raw, page_number=1, section_title=None)], 1


def _split_markdown_sections(raw: str) -> List[ExtractedSection]:
    lines = raw.splitlines()
    sections: List[ExtractedSection] = []
    current_title: Optional[str] = None
    buf: List[str] = []

    for line in lines:
        m = re.match(r"^(#{1,3})\s+(.+)$", line.strip())
        if m:
            if buf:
                body = "\n".join(buf).strip()
                if body:
                    sections.append(ExtractedSection(text=body, page_number=1, section_title=current_title))
                buf = []
            current_title = m.group(2).strip()[:120]
        else:
            buf.append(line)

    if buf:
        body = "\n".join(buf).strip()
        if body:
            sections.append(ExtractedSection(text=body, page_number=1, section_title=current_title))

    return sections or [ExtractedSection(text=raw, page_number=1, section_title=None)]


def chunk_sections(
    sections: List[ExtractedSection],
    target_tokens: int = settings.CHUNK_TARGET_TOKENS,
    overlap_tokens: int = settings.CHUNK_OVERLAP_TOKENS,
) -> List[ChunkPayload]:
    """Split extracted sections into overlapping chunks suitable for RAG."""
    chunks: List[ChunkPayload] = []

    for sec in sections:
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", sec.text) if p.strip()]
        if not paragraphs:
            continue

        current: List[str] = []
        current_tokens = 0

        for para in paragraphs:
            para_tokens = estimate_tokens(para)
            if para_tokens > target_tokens:
                # Flush accumulated first
                if current:
                    joined = "\n\n".join(current)
                    chunks.append(ChunkPayload(
                        content=joined,
                        page_number=sec.page_number,
                        section_title=sec.section_title,
                        token_count=estimate_tokens(joined),
                    ))
                    current = []
                    current_tokens = 0
                # Split oversized paragraph by sentences
                sentences = re.split(r"(?<=[.!?])\s+", para)
                s_buf: List[str] = []
                s_tok = 0
                for sent in sentences:
                    st = estimate_tokens(sent)
                    if s_buf and s_tok + st > target_tokens:
                        joined = " ".join(s_buf)
                        chunks.append(ChunkPayload(
                            content=joined,
                            page_number=sec.page_number,
                            section_title=sec.section_title,
                            token_count=estimate_tokens(joined),
                        ))
                        # Overlap tail
                        overlap = s_buf[-1:] if overlap_tokens > 0 else []
                        s_buf = overlap + [sent]
                        s_tok = sum(estimate_tokens(x) for x in s_buf)
                    else:
                        s_buf.append(sent)
                        s_tok += st
                if s_buf:
                    joined = " ".join(s_buf)
                    chunks.append(ChunkPayload(
                        content=joined,
                        page_number=sec.page_number,
                        section_title=sec.section_title,
                        token_count=estimate_tokens(joined),
                    ))
                continue

            if current and current_tokens + para_tokens > target_tokens:
                joined = "\n\n".join(current)
                chunks.append(ChunkPayload(
                    content=joined,
                    page_number=sec.page_number,
                    section_title=sec.section_title,
                    token_count=estimate_tokens(joined),
                ))
                overlap = current[-1:] if overlap_tokens > 0 else []
                current = overlap + [para]
                current_tokens = sum(estimate_tokens(x) for x in current)
            else:
                current.append(para)
                current_tokens += para_tokens

        if current:
            joined = "\n\n".join(current)
            chunks.append(ChunkPayload(
                content=joined,
                page_number=sec.page_number,
                section_title=sec.section_title,
                token_count=estimate_tokens(joined),
            ))

    return chunks


def embed_texts(texts: List[str], api_key: str, model: str) -> Optional[List[List[float]]]:
    """Generate dense embeddings using Gemini API. Returns None if unavailable."""
    if not api_key or not texts:
        return None
    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        vectors: List[List[float]] = []
        batch_size = 50
        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            res = client.models.embed_content(model=model, contents=batch)
            for emb in res.embeddings:
                vectors.append(list(emb.values))
        return vectors
    except Exception:
        return None


def index_document(db: Session, doc: Document, raw_text_override: Optional[str] = None) -> Document:
    """Extract, chunk, optionally embed, and persist chunks for a document."""
    doc.status = "processing"
    doc.error_message = None
    db.commit()

    try:
        # Clear any prior chunks on re-index
        db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()
        db.commit()

        if raw_text_override is not None:
            sections = _split_markdown_sections(raw_text_override.strip())
            page_count = 1
        else:
            if not doc.file_path or not Path(doc.file_path).exists():
                raise FileNotFoundError("Document source file not found on disk.")
            sections, page_count = extract_sections(Path(doc.file_path), doc.file_type)

        chunks = chunk_sections(sections)
        if not chunks:
            raise ValueError("No readable text content found in this document.")

        cfg = get_runtime_config(db)
        vectors = embed_texts(
            [c.content for c in chunks],
            api_key=cfg["gemini_api_key"],
            model=cfg["embedding_model"],
        )

        for idx, chunk in enumerate(chunks):
            vec_json = json.dumps(vectors[idx]) if vectors and idx < len(vectors) else None
            db.add(DocumentChunk(
                document_id=doc.id,
                workspace_id=doc.workspace_id,
                chunk_index=idx,
                content=chunk.content,
                page_number=chunk.page_number,
                section_title=chunk.section_title,
                token_count=chunk.token_count,
                embedding_json=vec_json,
            ))

        doc.page_count = page_count
        doc.chunk_count = len(chunks)
        doc.embedding_model = cfg["embedding_model"] if vectors else "bm25-local"
        doc.status = "indexed" if vectors else "bm25_only"
        doc.last_indexed_at = utcnow()
        db.commit()
        db.refresh(doc)
        return doc
    except Exception as exc:
        doc.status = "failed"
        doc.error_message = str(exc)
        db.commit()
        db.refresh(doc)
        return doc
