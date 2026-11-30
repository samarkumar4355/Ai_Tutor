export type TutorMode =
  | 'socratic'
  | 'deep_explanation'
  | 'quick_answer'
  | 'coding_tutor'
  | 'exam_prep'
  | 'eli5';

export type KnowledgeScope = 'hybrid' | 'knowledge_only';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export interface TutorModeMeta {
  id: TutorMode;
  label: string;
  description: string;
}

export const TUTOR_MODES: TutorModeMeta[] = [
  { id: 'socratic', label: 'Socratic', description: 'Guided discovery with probing questions' },
  { id: 'deep_explanation', label: 'Deep Dive', description: 'Structured explanation, analogy & pitfalls' },
  { id: 'quick_answer', label: 'Quick Answer', description: 'Crisp, direct 1-4 sentence response' },
  { id: 'coding_tutor', label: 'Coding Tutor', description: 'Algorithms, code blocks & complexity' },
  { id: 'exam_prep', label: 'Exam Prep', description: 'High-yield review & active recall' },
  { id: 'eli5', label: 'ELI5', description: 'Everyday analogies, zero jargon' },
];

export interface Workspace {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  document_count: number;
  conversation_count: number;
}

export interface StudyDocument {
  id: string;
  workspace_id: string;
  name: string;
  original_name: string;
  file_type: string;
  status: 'pending' | 'processing' | 'indexed' | 'bm25_only' | 'failed';
  file_size: number;
  page_count: number;
  chunk_count: number;
  embedding_model?: string | null;
  error_message?: string | null;
  uploaded_at: string;
  last_indexed_at?: string | null;
}

export interface DocumentChunk {
  id: string;
  chunk_index: number;
  content: string;
  page_number?: number | null;
  section_title?: string | null;
  token_count: number;
}

export interface Citation {
  id: string;
  source_number: number;
  document_id: string;
  document_name: string;
  chunk_id: string;
  excerpt: string;
  page_number?: number | null;
  section_title?: string | null;
  score: number;
}

export interface RAGTraceChunk {
  id: string;
  document_id: string;
  document_name: string;
  page_number?: number | null;
  section_title?: string | null;
  dense_score: number;
  sparse_score: number;
  fused_score: number;
  excerpt: string;
}

export interface RAGTrace {
  original_query: string;
  retrieval_method: string;
  retrieval_latency_ms: number;
  generation_latency_ms: number;
  context_tokens: number;
  total_candidates: number;
  total_tokens?: number;
  retrieved_chunks: RAGTraceChunk[];
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  tutor_mode?: TutorMode | null;
  citations: Citation[];
  follow_ups: string[];
  rag_trace?: RAGTrace | null;
  feedback?: 'positive' | 'negative' | null;
  is_bookmarked: boolean;
  created_at: string;
  isStreaming?: boolean;
}

export interface Conversation {
  id: string;
  workspace_id: string;
  title: string;
  tutor_mode: TutorMode;
  knowledge_scope: KnowledgeScope;
  selected_document_ids: string[];
  message_count: number;
  last_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  source_hint?: string | null;
}

export interface Quiz {
  id: string;
  workspace_id: string;
  title: string;
  topic: string;
  difficulty: DifficultyLevel;
  questions: QuizQuestion[];
  last_score?: number | null;
  attempts_count: number;
  created_at: string;
}

export interface QuizSubmitResult {
  quiz_id: string;
  correct: number;
  total: number;
  score: number;
  results: {
    id: string;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
    explanation: string;
  }[];
}

export interface SupportedModel {
  id: string;
  label: string;
  description: string;
}

export interface AppSettings {
  has_api_key: boolean;
  masked_api_key: string;
  llm_model: string;
  embedding_model: string;
  default_tutor_mode: TutorMode;
  default_knowledge_scope: KnowledgeScope;
  temperature: number;
  supported_models: SupportedModel[];
}
