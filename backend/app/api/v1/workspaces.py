"""Workspace CRUD endpoints."""
from __future__ import annotations

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.models import Conversation, Document, Workspace
from app.schemas import WorkspaceCreate, WorkspaceOut, WorkspaceUpdate

router = APIRouter()


def _to_out(db: Session, ws: Workspace) -> WorkspaceOut:
    doc_count = db.query(func.count(Document.id)).filter(Document.workspace_id == ws.id).scalar() or 0
    conv_count = db.query(func.count(Conversation.id)).filter(Conversation.workspace_id == ws.id).scalar() or 0
    return WorkspaceOut(
        id=ws.id,
        name=ws.name,
        description=ws.description,
        created_at=ws.created_at,
        updated_at=ws.updated_at,
        document_count=doc_count,
        conversation_count=conv_count,
    )


@router.get("", response_model=List[WorkspaceOut])
def list_workspaces(db: Session = Depends(get_db)):
    rows = db.query(Workspace).order_by(Workspace.created_at.asc()).all()
    return [_to_out(db, ws) for ws in rows]


@router.post("", response_model=WorkspaceOut, status_code=201)
def create_workspace(payload: WorkspaceCreate, db: Session = Depends(get_db)):
    ws = Workspace(name=payload.name.strip(), description=payload.description.strip())
    db.add(ws)
    db.commit()
    db.refresh(ws)
    return _to_out(db, ws)


@router.patch("/{workspace_id}", response_model=WorkspaceOut)
def update_workspace(workspace_id: str, payload: WorkspaceUpdate, db: Session = Depends(get_db)):
    ws = db.query(Workspace).filter(Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    if payload.name is not None:
        ws.name = payload.name.strip()
    if payload.description is not None:
        ws.description = payload.description.strip()
    db.commit()
    db.refresh(ws)
    return _to_out(db, ws)


@router.delete("/{workspace_id}", status_code=204)
def delete_workspace(workspace_id: str, db: Session = Depends(get_db)):
    ws = db.query(Workspace).filter(Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    total = db.query(func.count(Workspace.id)).scalar() or 0
    if total <= 1:
        raise HTTPException(status_code=400, detail="Cannot delete the last workspace")
    db.delete(ws)
    db.commit()
