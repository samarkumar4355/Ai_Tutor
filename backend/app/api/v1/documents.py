"""Document upload, note creation, inspection, reindexing, and deletion endpoints."""
from __future__ import annotations

import uuid
from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.models import Document, DocumentChunk, Workspace
from app.rag.ingestion import index_document
from app.schemas import DocumentChunkOut, DocumentOut, NoteCreate

router = APIRouter()

ALLOWED_EXTENSIONS = {"pdf", "docx", "txt", "md", "csv", "json"}


def _doc_to_out(doc: Document) -> DocumentOut:
    return DocumentOut(
        id=doc.id,
        workspace_id=doc.workspace_id,
        name=doc.name,
        original_name=doc.original_name,
        file_type=doc.file_type,
        status=doc.status,
        file_size=doc.file_size,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        embedding_model=doc.embedding_model,
        error_message=doc.error_message,
        uploaded_at=doc.uploaded_at,
        last_indexed_at=doc.last_indexed_at,
    )


@router.get("", response_model=List[DocumentOut])
def list_documents(workspace_id: str, db: Session = Depends(get_db)):
    docs = (
        db.query(Document)
        .filter(Document.workspace_id == workspace_id)
        .order_by(Document.uploaded_at.desc())
        .all()
    )
    return [_doc_to_out(d) for d in docs]


@router.post("/upload", response_model=DocumentOut, status_code=201)
async def upload_document(
    workspace_id: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    ws = db.query(Workspace).filter(Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    filename = file.filename or "untitled.txt"
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '.{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    content_bytes = await file.read()
    if not content_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    dest_dir = Path(settings.UPLOAD_DIR) / workspace_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4()}.{ext}"
    dest_path = dest_dir / stored_name
    dest_path.write_bytes(content_bytes)

    doc = Document(
        workspace_id=workspace_id,
        name=filename,
        original_name=filename,
        file_type=ext,
        file_path=str(dest_path),
        status="pending",
        file_size=len(content_bytes),
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    doc = index_document(db, doc)
    return _doc_to_out(doc)


@router.post("/note", response_model=DocumentOut, status_code=201)
def create_note_document(payload: NoteCreate, db: Session = Depends(get_db)):
    ws = db.query(Workspace).filter(Workspace.id == payload.workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")

    dest_dir = Path(settings.UPLOAD_DIR) / payload.workspace_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / f"{uuid.uuid4()}.md"
    dest_path.write_text(payload.content, encoding="utf-8")

    title = payload.title.strip()
    doc = Document(
        workspace_id=payload.workspace_id,
        name=title,
        original_name=f"{title}.md",
        file_type="note",
        file_path=str(dest_path),
        status="pending",
        file_size=len(payload.content.encode("utf-8")),
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    doc = index_document(db, doc, raw_text_override=payload.content)
    return _doc_to_out(doc)


@router.post("/{document_id}/reindex", response_model=DocumentOut)
def reindex_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    doc = index_document(db, doc)
    return _doc_to_out(doc)


@router.get("/{document_id}/chunks", response_model=List[DocumentChunkOut])
def get_document_chunks(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(DocumentChunk.chunk_index.asc())
        .all()
    )
    return [
        DocumentChunkOut(
            id=c.id,
            chunk_index=c.chunk_index,
            content=c.content,
            page_number=c.page_number,
            section_title=c.section_title,
            token_count=c.token_count,
        )
        for c in chunks
    ]


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.file_path:
        try:
            Path(doc.file_path).unlink(missing_ok=True)
        except OSError:
            pass
    db.delete(doc)
    db.commit()
