"""Streaming AI tutor chat, feedback, and bookmark endpoints."""
from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.db.session import SessionLocal, get_db
from app.models.models import Conversation, Message, utcnow
from app.rag.generation import stream_tutor_response
from app.rag.retrieval import retrieve_chunks
from app.schemas import ChatStreamRequest, FeedbackUpdate, MessageOut
from app.services.settings_service import get_runtime_config
from app.api.v1.conversations import msg_to_out

router = APIRouter()


@router.post("/stream")
async def chat_stream(payload: ChatStreamRequest, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == payload.conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    cfg = get_runtime_config(db)

    # Load prior conversation history before appending current user message
    prior_msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    history = [{"role": m.role, "content": m.content} for m in prior_msgs[-10:]]

    # Auto-title new conversations from the first user prompt
    if not prior_msgs and (conv.title == "New Study Session" or not conv.title.strip()):
        conv.title = payload.message.strip()[:64]

    conv.tutor_mode = payload.tutor_mode
    conv.knowledge_scope = payload.knowledge_scope
    conv.updated_at = utcnow()

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=payload.message.strip(),
        tutor_mode=payload.tutor_mode,
    )
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    # Determine document scope
    doc_ids = payload.document_ids
    if doc_ids is None:
        try:
            stored = json.loads(conv.selected_document_ids_json or "[]")
            doc_ids = stored if stored else None
        except Exception:
            doc_ids = None

    chunks, trace = retrieve_chunks(
        db,
        query=payload.message.strip(),
        workspace_id=conv.workspace_id,
        api_key=cfg["gemini_api_key"],
        embedding_model=cfg["embedding_model"],
        document_ids=doc_ids,
    )

    conv_id = conv.id
    tutor_mode = payload.tutor_mode
    knowledge_scope = payload.knowledge_scope
    query_text = payload.message.strip()

    async def event_generator():
        async for evt in stream_tutor_response(
            query=query_text,
            chunks=chunks,
            trace=trace,
            api_key=cfg["gemini_api_key"],
            model=cfg["llm_model"],
            tutor_mode=tutor_mode,
            knowledge_scope=knowledge_scope,
            temperature=cfg["temperature"],
            history=history,
        ):
            if evt["type"] == "done":
                # Persist assistant message using a fresh DB session
                save_db = SessionLocal()
                try:
                    assistant_msg = Message(
                        conversation_id=conv_id,
                        role="assistant",
                        content=evt["full_content"],
                        tutor_mode=tutor_mode,
                        citations_json=json.dumps(evt["citations"]),
                        follow_ups_json=json.dumps(evt["follow_ups"]),
                        rag_trace_json=json.dumps(evt["trace"]),
                    )
                    save_db.add(assistant_msg)
                    c = save_db.query(Conversation).filter(Conversation.id == conv_id).first()
                    if c:
                        c.updated_at = utcnow()
                    save_db.commit()
                    save_db.refresh(assistant_msg)
                    evt["message_id"] = assistant_msg.id
                finally:
                    save_db.close()

            yield f"data: {json.dumps(evt)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/messages/{message_id}/feedback", response_model=MessageOut)
def set_message_feedback(message_id: str, payload: FeedbackUpdate, db: Session = Depends(get_db)):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    msg.feedback = payload.feedback
    db.commit()
    db.refresh(msg)
    return msg_to_out(msg)


@router.post("/messages/{message_id}/bookmark", response_model=MessageOut)
def toggle_bookmark(message_id: str, db: Session = Depends(get_db)):
    msg = db.query(Message).filter(Message.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    msg.is_bookmarked = not msg.is_bookmarked
    db.commit()
    db.refresh(msg)
    return msg_to_out(msg)
