"""End-to-end backend API tests (workspaces, ingestion, hybrid retrieval, chat SSE, quizzes, settings)."""
from __future__ import annotations

import json
from types import SimpleNamespace
import pytest
from fastapi.testclient import TestClient

from app.main import app, init_db
from app.db.session import Base, engine


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    init_db()
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_default_workspace(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["llm_model"] == "gemini-4-hydrogen"

    ws_res = client.get("/api/v1/workspaces")
    assert ws_res.status_code == 200
    workspaces = ws_res.json()
    assert len(workspaces) == 1
    assert workspaces[0]["name"] == "General Study"


def test_workspace_crud(client: TestClient):
    created = client.post("/api/v1/workspaces", json={"name": "Algorithms", "description": "CS 301"}).json()
    assert created["name"] == "Algorithms"

    updated = client.patch(f"/api/v1/workspaces/{created['id']}", json={"name": "Data Structures"}).json()
    assert updated["name"] == "Data Structures"

    deleted = client.delete(f"/api/v1/workspaces/{created['id']}")
    assert deleted.status_code == 204


def test_note_ingestion_retrieval_and_chunks(client: TestClient):
    ws_id = client.get("/api/v1/workspaces").json()[0]["id"]

    note_res = client.post(
        "/api/v1/documents/note",
        json={
            "workspace_id": ws_id,
            "title": "Binary Search Notes",
            "content": "# Binary Search\n\nBinary search runs in O(log n) time on sorted arrays.\n\nEach step halves the search interval by comparing the target with the middle element.",
        },
    )
    assert note_res.status_code == 201
    doc = note_res.json()
    assert doc["chunk_count"] >= 1
    assert doc["status"] in ("indexed", "bm25_only")

    chunks = client.get(f"/api/v1/documents/{doc['id']}/chunks").json()
    assert len(chunks) >= 1
    assert "Binary search" in chunks[0]["content"]


def test_settings_and_mocked_chat_stream(client: TestClient, monkeypatch):
    ws_id = client.get("/api/v1/workspaces").json()[0]["id"]

    # Add a document for RAG
    client.post(
        "/api/v1/documents/note",
        json={
            "workspace_id": ws_id,
            "title": "Thermodynamics",
            "content": "The First Law of Thermodynamics states that energy cannot be created or destroyed, only transformed.",
        },
    )

    # Save dummy key in settings
    s_res = client.put("/api/v1/settings", json={"gemini_api_key": "test-key-12345678", "llm_model": "gemini-4-hydrogen"})
    assert s_res.status_code == 200
    assert s_res.json()["has_api_key"] is True
    assert s_res.json()["masked_api_key"].startswith("test")

    conv = client.post(
        "/api/v1/conversations",
        json={"workspace_id": ws_id, "tutor_mode": "socratic", "knowledge_scope": "hybrid"},
    ).json()

    # Mock google.genai.Client.interactions.create
    class FakeClient:
        def __init__(self, api_key=None):
            self.interactions = self

        def create(self, **kwargs):
            yield SimpleNamespace(event_type="step.delta", delta=SimpleNamespace(type="text", text="Energy is conserved [Source 1]. "))
            yield SimpleNamespace(event_type="step.delta", delta=SimpleNamespace(type="text", text="What happens to heat in a closed system?"))
            yield SimpleNamespace(event_type="interaction.completed", interaction=SimpleNamespace(usage=SimpleNamespace(total_tokens=42)))

    import google.genai
    monkeypatch.setattr(google.genai, "Client", FakeClient)

    stream_res = client.post(
        "/api/v1/chat/stream",
        json={
            "conversation_id": conv["id"],
            "message": "What is the first law of thermodynamics?",
            "tutor_mode": "socratic",
            "knowledge_scope": "hybrid",
        },
    )
    assert stream_res.status_code == 200
    lines = [ln for ln in stream_res.text.splitlines() if ln.startswith("data: ")]
    events = [json.loads(ln[6:]) for ln in lines]
    types = [e["type"] for e in events]
    assert "trace" in types
    assert "token" in types
    assert "done" in types

    done_evt = next(e for e in events if e["type"] == "done")
    assert "Energy is conserved [Source 1]." in done_evt["full_content"]
    assert len(done_evt["citations"]) >= 1

    # Verify persisted messages and feedback/bookmark
    msgs = client.get(f"/api/v1/conversations/{conv['id']}/messages").json()
    assert len(msgs) == 2
    assistant_id = msgs[1]["id"]

    fb = client.post(f"/api/v1/chat/messages/{assistant_id}/feedback", json={"feedback": "positive"}).json()
    assert fb["feedback"] == "positive"

    bm = client.post(f"/api/v1/chat/messages/{assistant_id}/bookmark").json()
    assert bm["is_bookmarked"] is True


def test_quiz_generation_and_submission(client: TestClient, monkeypatch):
    ws_id = client.get("/api/v1/workspaces").json()[0]["id"]
    client.put("/api/v1/settings", json={"gemini_api_key": "test-key-12345678"})

    class FakeQuizClient:
        def __init__(self, api_key=None):
            self.interactions = self

        def create(self, **kwargs):
            payload = {
                "title": "Quick Physics Check",
                "questions": [
                    {
                        "id": "q1",
                        "question": "What is SI unit of force?",
                        "options": ["Newton", "Joule", "Watt", "Pascal"],
                        "correct_answer": "Newton",
                        "explanation": "Force is measured in Newtons (kg·m/s^2).",
                        "source_hint": "Mechanics",
                    }
                ],
            }
            return SimpleNamespace(output_text=json.dumps(payload))

    import google.genai
    monkeypatch.setattr(google.genai, "Client", FakeQuizClient)

    gen = client.post(
        "/api/v1/quizzes/generate",
        json={
            "workspace_id": ws_id,
            "topic": "Newtonian Mechanics",
            "document_ids": [],
            "difficulty": "beginner",
            "question_count": 1,
        },
    )
    assert gen.status_code == 201
    quiz = gen.json()
    assert quiz["title"] == "Quick Physics Check"

    sub = client.post(f"/api/v1/quizzes/{quiz['id']}/submit", json={"answers": {"q1": "Newton"}})
    assert sub.status_code == 200
    assert sub.json()["score"] == 100.0
    assert sub.json()["correct"] == 1
