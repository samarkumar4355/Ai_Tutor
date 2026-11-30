"""Hybrid retrieval combining dense Gemini embeddings (cosine) + sparse BM25 + RRF."""
from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np
from rank_bm25 import BM25Okapi
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import Document, DocumentChunk
from app.rag.ingestion import embed_texts


@dataclass
class RetrievedChunk:
    id: str
    document_id: str
    document_name: str
    content: str
    page_number: Optional[int]
    section_title: Optional[str]
    dense_score: float = 0.0
    sparse_score: float = 0.0
    fused_score: float = 0.0
    final_rank: int = 0


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def retrieve_chunks(
    db: Session,
    *,
    query: str,
    workspace_id: str,
    api_key: str,
    embedding_model: str,
    document_ids: Optional[List[str]] = None,
    top_k: int = settings.RETRIEVAL_TOP_K,
    final_k: int = settings.FINAL_CONTEXT_K,
) -> Tuple[List[RetrievedChunk], dict]:
    """Run hybrid retrieval (dense cosine + BM25 + RRF) over SQLite chunks."""
    t0 = time.monotonic()

    q = (
        db.query(DocumentChunk, Document.name)
        .join(Document, DocumentChunk.document_id == Document.id)
        .filter(DocumentChunk.workspace_id == workspace_id)
        .filter(Document.status.in_(["indexed", "bm25_only"]))
    )
    if document_ids:
        q = q.filter(DocumentChunk.document_id.in_(document_ids))

    rows = q.all()
    if not rows:
        latency_ms = int((time.monotonic() - t0) * 1000)
        return [], {
            "original_query": query,
            "retrieval_method": "none",
            "retrieval_latency_ms": latency_ms,
            "generation_latency_ms": 0,
            "context_tokens": 0,
            "total_candidates": 0,
            "retrieved_chunks": [],
        }

    # Build candidate pool
    chunk_map: Dict[str, RetrievedChunk] = {}
    corpus_tokens: List[List[str]] = []
    chunk_ids: List[str] = []
    dense_vectors: List[Optional[np.ndarray]] = []

    for chunk, doc_name in rows:
        rc = RetrievedChunk(
            id=chunk.id,
            document_id=chunk.document_id,
            document_name=doc_name,
            content=chunk.content,
            page_number=chunk.page_number,
            section_title=chunk.section_title,
        )
        chunk_map[chunk.id] = rc
        chunk_ids.append(chunk.id)
        corpus_tokens.append(_tokenize(chunk.content))
        if chunk.embedding_json:
            try:
                vec = np.array(json.loads(chunk.embedding_json), dtype=np.float32)
                norm = np.linalg.norm(vec)
                dense_vectors.append(vec / norm if norm > 0 else None)
            except Exception:
                dense_vectors.append(None)
        else:
            dense_vectors.append(None)

    # Sparse BM25 ranking
    bm25 = BM25Okapi(corpus_tokens)
    query_tokens = _tokenize(query)
    sparse_scores = bm25.get_scores(query_tokens) if query_tokens else np.zeros(len(chunk_ids))

    sparse_order = np.argsort(-sparse_scores)[:top_k]
    sparse_ranks: Dict[str, int] = {}
    for rank, idx in enumerate(sparse_order):
        score = float(sparse_scores[idx])
        if score > 0:
            cid = chunk_ids[idx]
            chunk_map[cid].sparse_score = round(score, 4)
            sparse_ranks[cid] = rank

    # Dense cosine similarity ranking (if query & chunks have embeddings)
    dense_ranks: Dict[str, int] = {}
    has_dense = any(v is not None for v in dense_vectors)
    query_vec_list = embed_texts([query], api_key=api_key, model=embedding_model) if (has_dense and api_key) else None

    if query_vec_list and query_vec_list[0]:
        qvec = np.array(query_vec_list[0], dtype=np.float32)
        qnorm = np.linalg.norm(qvec)
        if qnorm > 0:
            qvec = qvec / qnorm
            dense_pairs: List[Tuple[int, float]] = []
            for idx, dvec in enumerate(dense_vectors):
                if dvec is not None and dvec.shape == qvec.shape:
                    sim = float(np.dot(dvec, qvec))
                    dense_pairs.append((idx, sim))
            dense_pairs.sort(key=lambda x: x[1], reverse=True)
            for rank, (idx, sim) in enumerate(dense_pairs[:top_k]):
                cid = chunk_ids[idx]
                chunk_map[cid].dense_score = round(sim, 4)
                dense_ranks[cid] = rank

    # Reciprocal Rank Fusion (RRF)
    rrf_k = 60
    fused_scores: Dict[str, float] = {}
    candidate_ids = set(sparse_ranks.keys()) | set(dense_ranks.keys())

    # If BM25 had zero lexical overlap and no dense embeddings exist, still return top chunks
    if not candidate_ids:
        for idx, cid in enumerate(chunk_ids[:final_k]):
            fused_scores[cid] = 1.0 / (rrf_k + idx + 1)
    else:
        for cid in candidate_ids:
            score = 0.0
            if cid in dense_ranks:
                score += 1.0 / (rrf_k + dense_ranks[cid] + 1)
            if cid in sparse_ranks:
                score += 1.0 / (rrf_k + sparse_ranks[cid] + 1)
            fused_scores[cid] = score

    sorted_ids = sorted(fused_scores.keys(), key=lambda c: fused_scores[c], reverse=True)[:final_k]

    final_chunks: List[RetrievedChunk] = []
    for rank, cid in enumerate(sorted_ids):
        rc = chunk_map[cid]
        rc.fused_score = round(fused_scores[cid], 5)
        rc.final_rank = rank + 1
        final_chunks.append(rc)

    method = "hybrid" if (dense_ranks and sparse_ranks) else ("dense" if dense_ranks else "bm25")
    latency_ms = int((time.monotonic() - t0) * 1000)

    trace = {
        "original_query": query,
        "retrieval_method": method,
        "retrieval_latency_ms": latency_ms,
        "generation_latency_ms": 0,
        "context_tokens": sum(max(1, len(c.content) // 4) for c in final_chunks),
        "total_candidates": len(rows),
        "retrieved_chunks": [
            {
                "id": c.id,
                "document_id": c.document_id,
                "document_name": c.document_name,
                "page_number": c.page_number,
                "section_title": c.section_title,
                "dense_score": c.dense_score,
                "sparse_score": c.sparse_score,
                "fused_score": c.fused_score,
                "excerpt": c.content[:260] + ("..." if len(c.content) > 260 else ""),
            }
            for c in final_chunks
        ],
    }

    return final_chunks, trace
