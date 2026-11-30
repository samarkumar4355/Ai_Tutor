"""Pydantic request and response schemas for the API."""
from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


# ---- Workspaces ----
class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""


class WorkspaceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str
    created_at: datetime
    updated_at: datetime
    document_count: int = 0
    conversation_count: int = 0


# ---- Documents ----
class NoteCreate(BaseModel):
    workspace_id: str
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1)


class DocumentOut(BaseModel):
    id: str
    workspace_id: str
    name: str
    original_name: str
    file_type: str
    status: str
    file_size: int
    page_count: int
    chunk_count: int
    embedding_model: Optional[str] = None
    error_message: Optional[str] = None
    uploaded_at: datetime
    last_indexed_at: Optional[datetime] = None


class DocumentChunkOut(BaseModel):
    id: str
    chunk_index: int
    content: str
    page_number: Optional[int] = None
    section_title: Optional[str] = None
    token_count: int


# ---- Conversations & Messages ----
class ConversationCreate(BaseModel):
    workspace_id: str
    title: str = "New Study Session"
    tutor_mode: str = "socratic"
    knowledge_scope: str = "hybrid"
    selected_document_ids: List[str] = Field(default_factory=list)


class ConversationUpdate(BaseModel):
    title: Optional[str] = None
    tutor_mode: Optional[str] = None
    knowledge_scope: Optional[str] = None
    selected_document_ids: Optional[List[str]] = None


class ConversationOut(BaseModel):
    id: str
    workspace_id: str
    title: str
    tutor_mode: str
    knowledge_scope: str
    selected_document_ids: List[str]
    message_count: int
    last_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class MessageOut(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    tutor_mode: Optional[str] = None
    citations: List[Any] = Field(default_factory=list)
    follow_ups: List[str] = Field(default_factory=list)
    rag_trace: Optional[dict] = None
    feedback: Optional[str] = None
    is_bookmarked: bool = False
    created_at: datetime


class ChatStreamRequest(BaseModel):
    conversation_id: str
    message: str = Field(min_length=1)
    tutor_mode: str = "socratic"
    knowledge_scope: str = "hybrid"
    document_ids: Optional[List[str]] = None


class FeedbackUpdate(BaseModel):
    feedback: Optional[str] = Field(default=None, pattern="^(positive|negative)$")


# ---- Quizzes ----
class QuizGenerateRequest(BaseModel):
    workspace_id: str
    topic: str = ""
    document_ids: List[str] = Field(default_factory=list)
    difficulty: str = "intermediate"
    question_count: int = Field(default=5, ge=1, le=15)


class QuizSubmitRequest(BaseModel):
    answers: dict[str, str]


class QuizOut(BaseModel):
    id: str
    workspace_id: str
    title: str
    topic: str
    difficulty: str
    questions: List[Any]
    last_score: Optional[float] = None
    attempts_count: int = 0
    created_at: datetime


# ---- Settings ----
class SettingsUpdate(BaseModel):
    gemini_api_key: Optional[str] = None
    llm_model: Optional[str] = None
    embedding_model: Optional[str] = None
    default_tutor_mode: Optional[str] = None
    default_knowledge_scope: Optional[str] = None
    temperature: Optional[float] = None
