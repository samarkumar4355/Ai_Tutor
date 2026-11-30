"""Conversation and message history endpoints."""
from __future__ import annotations

import json
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.models import Conversation, Message, Workspace
from app.schemas import ConversationCreate, ConversationOut, ConversationUpdate, MessageOut

router = APIRouter()


def _conv_to_out(db: Session, conv: Conversation) -> ConversationOut:
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.desc())
        .all()
    )
    last_msg = msgs[0].content[:120] if msgs else None
    try:
        doc_ids = json.loads(conv.selected_document_ids_json or "[]")
    except Exception:
        doc_ids = []
    return ConversationOut(
        id=conv.id,
        workspace_id=conv.workspace_id,
        title=conv.title,
        tutor_mode=conv.tutor_mode,
        knowledge_scope=conv.knowledge_scope,
        selected_document_ids=doc_ids,
        message_count=len(msgs),
        last_message=last_msg,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


def msg_to_out(m: Message) -> MessageOut:
    return MessageOut(
        id=m.id,
        conversation_id=m.conversation_id,
        role=m.role,
        content=m.content,
        tutor_mode=m.tutor_mode,
        citations=json.loads(m.citations_json or "[]"),
        follow_ups=json.loads(m.follow_ups_json or "[]"),
        rag_trace=json.loads(m.rag_trace_json) if m.rag_trace_json else None,
        feedback=m.feedback,
        is_bookmarked=m.is_bookmarked,
        created_at=m.created_at,
    )


@router.get("", response_model=List[ConversationOut])
def list_conversations(workspace_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(Conversation)
        .filter(Conversation.workspace_id == workspace_id)
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    return [_conv_to_out(db, c) for c in rows]


@router.post("", response_model=ConversationOut, status_code=201)
def create_conversation(payload: ConversationCreate, db: Session = Depends(get_db)):
    ws = db.query(Workspace).filter(Workspace.id == payload.workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    conv = Conversation(
        workspace_id=payload.workspace_id,
        title=payload.title.strip() or "New Study Session",
        tutor_mode=payload.tutor_mode,
        knowledge_scope=payload.knowledge_scope,
        selected_document_ids_json=json.dumps(payload.selected_document_ids),
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _conv_to_out(db, conv)


@router.get("/{conversation_id}", response_model=ConversationOut)
def get_conversation(conversation_id: str, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return _conv_to_out(db, conv)


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(conversation_id: str, payload: ConversationUpdate, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if payload.title is not None:
        conv.title = payload.title.strip() or conv.title
    if payload.tutor_mode is not None:
        conv.tutor_mode = payload.tutor_mode
    if payload.knowledge_scope is not None:
        conv.knowledge_scope = payload.knowledge_scope
    if payload.selected_document_ids is not None:
        conv.selected_document_ids_json = json.dumps(payload.selected_document_ids)
    db.commit()
    db.refresh(conv)
    return _conv_to_out(db, conv)


@router.delete("/{conversation_id}", status_code=204)
def delete_conversation(conversation_id: str, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    db.delete(conv)
    db.commit()


@router.get("/{conversation_id}/messages", response_model=List[MessageOut])
def get_messages(conversation_id: str, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return [msg_to_out(m) for m in msgs]
