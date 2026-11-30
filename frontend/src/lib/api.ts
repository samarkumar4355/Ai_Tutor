import type {
  AppSettings,
  ChatMessage,
  Conversation,
  DifficultyLevel,
  DocumentChunk,
  KnowledgeScope,
  Quiz,
  QuizSubmitResult,
  StudyDocument,
  TutorMode,
  Workspace,
} from '@/types';

const rawApiBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
export const API_BASE = rawApiBase ? `${rawApiBase}/api/v1` : '/api/v1';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Workspaces
  listWorkspaces: () => request<Workspace[]>('/workspaces'),
  createWorkspace: (name: string, description = '') =>
    request<Workspace>('/workspaces', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  deleteWorkspace: (id: string) =>
    request<void>(`/workspaces/${id}`, { method: 'DELETE' }),

  // Documents
  listDocuments: (workspaceId: string) =>
    request<StudyDocument[]>(`/documents?workspace_id=${encodeURIComponent(workspaceId)}`),
  uploadDocument: (workspaceId: string, file: File) => {
    const form = new FormData();
    form.append('workspace_id', workspaceId);
    form.append('file', file);
    return request<StudyDocument>('/documents/upload', { method: 'POST', body: form });
  },
  createNote: (workspaceId: string, title: string, content: string) =>
    request<StudyDocument>('/documents/note', {
      method: 'POST',
      body: JSON.stringify({ workspace_id: workspaceId, title, content }),
    }),
  reindexDocument: (docId: string) =>
    request<StudyDocument>(`/documents/${docId}/reindex`, { method: 'POST' }),
  getDocumentChunks: (docId: string) =>
    request<DocumentChunk[]>(`/documents/${docId}/chunks`),
  deleteDocument: (docId: string) =>
    request<void>(`/documents/${docId}`, { method: 'DELETE' }),

  // Conversations
  listConversations: (workspaceId: string) =>
    request<Conversation[]>(`/conversations?workspace_id=${encodeURIComponent(workspaceId)}`),
  createConversation: (payload: {
    workspace_id: string;
    title?: string;
    tutor_mode?: TutorMode;
    knowledge_scope?: KnowledgeScope;
    selected_document_ids?: string[];
  }) =>
    request<Conversation>('/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateConversation: (
    id: string,
    payload: Partial<{
      title: string;
      tutor_mode: TutorMode;
      knowledge_scope: KnowledgeScope;
      selected_document_ids: string[];
    }>
  ) =>
    request<Conversation>(`/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteConversation: (id: string) =>
    request<void>(`/conversations/${id}`, { method: 'DELETE' }),
  getMessages: (conversationId: string) =>
    request<ChatMessage[]>(`/conversations/${conversationId}/messages`),

  // Message actions
  setFeedback: (messageId: string, feedback: 'positive' | 'negative' | null) =>
    request<ChatMessage>(`/chat/messages/${messageId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    }),
  toggleBookmark: (messageId: string) =>
    request<ChatMessage>(`/chat/messages/${messageId}/bookmark`, { method: 'POST' }),

  // Quizzes
  listQuizzes: (workspaceId: string) =>
    request<Quiz[]>(`/quizzes?workspace_id=${encodeURIComponent(workspaceId)}`),
  generateQuiz: (payload: {
    workspace_id: string;
    topic: string;
    document_ids: string[];
    difficulty: DifficultyLevel;
    question_count: number;
  }) =>
    request<Quiz>('/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submitQuiz: (quizId: string, answers: Record<string, string>) =>
    request<QuizSubmitResult>(`/quizzes/${quizId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),
  deleteQuiz: (quizId: string) =>
    request<void>(`/quizzes/${quizId}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (payload: Partial<{
    gemini_api_key: string;
    llm_model: string;
    embedding_model: string;
    default_tutor_mode: TutorMode;
    default_knowledge_scope: KnowledgeScope;
    temperature: number;
  }>) =>
    request<AppSettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  testKey: () => request<{ ok: boolean; model: string; reply: string }>('/settings/test-key', { method: 'POST' }),
};
