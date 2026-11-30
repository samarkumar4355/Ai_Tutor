import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Baby,
  BookOpen,
  Code2,
  GraduationCap,
  Layers,
  Lightbulb,
  PanelRight,
  Send,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_BASE, api } from '@/lib/api';
import { MessageBubble } from '@/components/MessageBubble';
import { RAGInspector } from '@/components/RAGInspector';
import { SourceDrawer } from '@/components/SourceDrawer';
import {
  TUTOR_MODES,
  type ChatMessage,
  type Citation,
  type Conversation,
  type KnowledgeScope,
  type RAGTrace,
  type StudyDocument,
  type TutorMode,
} from '@/types';

const MODE_ICONS: Record<TutorMode, React.ElementType> = {
  socratic: Lightbulb,
  deep_explanation: Sparkles,
  quick_answer: Zap,
  coding_tutor: Code2,
  exam_prep: GraduationCap,
  eli5: Baby,
};

interface TutorPageProps {
  workspaceId: string;
  conversation: Conversation | null;
  documents: StudyDocument[];
  hasApiKey: boolean;
  defaultTutorMode: TutorMode;
  defaultKnowledgeScope: KnowledgeScope;
  onConversationCreated: (conv: Conversation) => void;
  onConversationUpdated: () => void;
  onGoToSettings: () => void;
  onGoToKnowledge: () => void;
}

export function TutorPage({
  workspaceId,
  conversation,
  documents,
  hasApiKey,
  defaultTutorMode,
  defaultKnowledgeScope,
  onConversationCreated,
  onConversationUpdated,
  onGoToSettings,
  onGoToKnowledge,
}: TutorPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tutorMode, setTutorMode] = useState<TutorMode>(defaultTutorMode);
  const [knowledgeScope, setKnowledgeScope] = useState<KnowledgeScope>(defaultKnowledgeScope);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeTrace, setActiveTrace] = useState<RAGTrace | null>(null);
  const [showInspector, setShowInspector] = useState(false);
  const [showSources, setShowSources] = useState(true);
  const [activeCitations, setActiveCitations] = useState<Citation[]>([]);
  const [selectedCitationId, setSelectedCitationId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!conversation) {
      setMessages([]);
      setTutorMode(defaultTutorMode);
      setKnowledgeScope(defaultKnowledgeScope);
      setSelectedDocIds([]);
      setActiveTrace(null);
      setActiveCitations([]);
      return;
    }

    setTutorMode(conversation.tutor_mode);
    setKnowledgeScope(conversation.knowledge_scope);
    setSelectedDocIds(conversation.selected_document_ids || []);

    api
      .getMessages(conversation.id)
      .then((msgs) => {
        setMessages(msgs);
        const lastWithCitations = [...msgs].reverse().find((m) => m.citations && m.citations.length > 0);
        setActiveCitations(lastWithCitations?.citations ?? []);
        const lastWithTrace = [...msgs].reverse().find((m) => m.rag_trace);
        setActiveTrace(lastWithTrace?.rag_trace ?? null);
      })
      .catch((err) => toast.error(err.message));
  }, [conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleToggleDocFilter = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setMessages((prev) => prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)));
  };

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query || isStreaming) return;

    setInput('');

    let activeConv = conversation;
    if (!activeConv) {
      try {
        activeConv = await api.createConversation({
          workspace_id: workspaceId,
          title: query.slice(0, 60),
          tutor_mode: tutorMode,
          knowledge_scope: knowledgeScope,
          selected_document_ids: selectedDocIds,
        });
        onConversationCreated(activeConv);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to start session');
        return;
      }
    }

    const tempUserId = `u-${Date.now()}`;
    const tempAssistantId = `a-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        conversation_id: activeConv!.id,
        role: 'user',
        content: query,
        citations: [],
        follow_ups: [],
        is_bookmarked: false,
        created_at: new Date().toISOString(),
      },
      {
        id: tempAssistantId,
        conversation_id: activeConv!.id,
        role: 'assistant',
        content: '',
        tutor_mode: tutorMode,
        citations: [],
        follow_ups: [],
        is_bookmarked: false,
        isStreaming: true,
        created_at: new Date().toISOString(),
      },
    ]);

    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`${API_BASE}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversation_id: activeConv.id,
          message: query,
          tutor_mode: tutorMode,
          knowledge_scope: knowledgeScope,
          document_ids: selectedDocIds.length > 0 ? selectedDocIds : null,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Chat request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((ln) => ln.startsWith('data: '));
          if (!line) continue;

          const evt = JSON.parse(line.slice(6));

          if (evt.type === 'trace') {
            setActiveTrace(evt.trace);
            if (evt.citations?.length > 0) {
              setActiveCitations(evt.citations);
            }
          } else if (evt.type === 'token') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + evt.content } : m
              )
            );
          } else if (evt.type === 'suggestions') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, follow_ups: evt.questions || [] } : m
              )
            );
          } else if (evt.type === 'done') {
            setActiveTrace(evt.trace);
            setActiveCitations(evt.citations || []);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      id: evt.message_id || tempAssistantId,
                      content: evt.full_content,
                      citations: evt.citations || [],
                      follow_ups: evt.follow_ups || [],
                      rag_trace: evt.trace,
                      isStreaming: false,
                    }
                  : m
              )
            );
            onConversationUpdated();
          } else if (evt.type === 'error') {
            toast.error(evt.message || 'Streaming error');
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: evt.message || 'Generation failed.', isStreaming: false }
                  : m
              )
            );
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Failed to connect to tutor';
        toast.error(msg);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempAssistantId ? { ...m, content: msg, isStreaming: false } : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleFeedback = async (messageId: string, fb: 'positive' | 'negative' | null) => {
    try {
      const updated = await api.setFeedback(messageId, fb);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback: updated.feedback } : m)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save feedback');
    }
  };

  const handleBookmark = async (messageId: string) => {
    try {
      const updated = await api.toggleBookmark(messageId);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, is_bookmarked: updated.is_bookmarked } : m))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle bookmark');
    }
  };

  const activeModeMeta = TUTOR_MODES.find((m) => m.id === tutorMode) ?? TUTOR_MODES[0];

  const starterPrompts = [
    'Break down the core concepts from my uploaded notes step by step',
    'Quiz me with a Socratic question to test my understanding',
    'Explain a hard concept with a clear everyday analogy',
    'Walk me through a worked problem and common mistakes',
  ];

  return (
    <div className="flex h-full overflow-hidden">
      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top Control Bar */}
        <header
          className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 flex-shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Mode Selector */}
            <div className="flex items-center gap-1 p-1 rounded-xl border" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              {TUTOR_MODES.map((m) => {
                const Icon = MODE_ICONS[m.id];
                const active = m.id === tutorMode;
                return (
                  <button
                    key={m.id}
                    onClick={() => setTutorMode(m.id)}
                    title={m.description}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all"
                    style={{
                      background: active ? 'var(--elevated)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--muted)',
                    }}
                  >
                    <Icon size={13} />
                    <span className="hidden xl:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Knowledge Scope Toggle */}
            <div className="flex items-center rounded-xl border p-1" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              {(['hybrid', 'knowledge_only'] as KnowledgeScope[]).map((scope) => {
                const active = knowledgeScope === scope;
                return (
                  <button
                    key={scope}
                    onClick={() => setKnowledgeScope(scope)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
                    style={{
                      background: active ? 'var(--elevated)' : 'transparent',
                      color: active ? 'var(--teal)' : 'var(--muted)',
                    }}
                  >
                    {scope === 'hybrid' ? 'Hybrid RAG' : 'Docs Only'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeTrace && (
              <button
                onClick={() => setShowInspector((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors"
                style={{
                  background: showInspector ? 'rgba(199,245,138,0.12)' : 'var(--surface)',
                  borderColor: showInspector ? 'var(--accent)' : 'var(--border)',
                  color: showInspector ? 'var(--accent)' : 'var(--muted)',
                }}
              >
                <Layers size={13} />
                RAG Trace
              </button>
            )}
            <button
              onClick={() => setShowSources((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors"
              style={{
                background: showSources ? 'var(--elevated)' : 'var(--surface)',
                borderColor: 'var(--border)',
                color: showSources ? 'var(--text)' : 'var(--muted)',
              }}
            >
              <PanelRight size={13} />
              Sources
            </button>
          </div>
        </header>

        {/* API Key Warning Banner */}
        {!hasApiKey && (
          <div
            className="px-5 py-2.5 border-b flex items-center justify-between gap-3 text-xs"
            style={{ background: 'rgba(211,166,107,0.12)', borderColor: 'rgba(211,166,107,0.3)', color: 'var(--amber)' }}
          >
            <div className="flex items-center gap-2">
              <AlertTriangle size={14} />
              <span>Add your Gemini API key to start chatting and generating semantic embeddings.</span>
            </div>
            <button
              onClick={onGoToSettings}
              className="px-3 py-1 rounded-md font-semibold flex-shrink-0"
              style={{ background: 'var(--amber)', color: '#101311' }}
            >
              Configure Key
            </button>
          </div>
        )}

        {/* Collapsible RAG Inspector */}
        {showInspector && activeTrace && (
          <RAGInspector trace={activeTrace} onClose={() => setShowInspector(false)} />
        )}

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-5 py-6">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto pt-8 text-center">
              <div
                className="w-12 h-12 rounded-2xl mx-auto mb-4 flex items-center justify-center"
                style={{ background: 'rgba(199,245,138,0.12)', border: '1px solid rgba(199,245,138,0.28)' }}
              >
                <Sparkles size={22} style={{ color: 'var(--accent)' }} />
              </div>
              <h1 className="font-display text-2xl font-semibold mb-2" style={{ color: 'var(--text)' }}>
                {activeModeMeta.label} Mode Ready
              </h1>
              <p className="text-sm mb-6" style={{ color: 'var(--muted)' }}>
                {activeModeMeta.description}.{' '}
                {documents.length > 0
                  ? `${documents.length} study document${documents.length === 1 ? '' : 's'} indexed in this workspace.`
                  : 'Upload PDFs or study notes to ground every answer with citations.'}
              </p>

              {documents.length === 0 && (
                <button
                  onClick={onGoToKnowledge}
                  className="mb-6 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border transition-colors hover:opacity-90"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--teal)' }}
                >
                  <BookOpen size={14} />
                  Upload Study Materials
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => sendMessage(prompt)}
                    className="p-3.5 rounded-xl text-xs leading-relaxed border transition-colors hover:opacity-90"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onSelectCitation={(cit) => {
                    setActiveCitations(msg.citations);
                    setSelectedCitationId(cit.id);
                    setShowSources(true);
                  }}
                  onFollowUp={(q) => sendMessage(q)}
                  onFeedback={handleFeedback}
                  onToggleBookmark={handleBookmark}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input Composer */}
        <div className="px-5 pb-5 pt-2 flex-shrink-0">
          <div
            className="max-w-3xl mx-auto rounded-2xl border p-2.5 flex items-end gap-2"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={`Ask Lumina in ${activeModeMeta.label} mode... (Enter to send, Shift+Enter for new line)`}
              className="flex-1 bg-transparent resize-none outline-none text-sm px-2 py-1"
              style={{ color: 'var(--text)' }}
            />
            {isStreaming ? (
              <button
                onClick={handleStopStreaming}
                className="p-2.5 rounded-xl flex-shrink-0 transition-opacity hover:opacity-90"
                style={{ background: 'var(--error)', color: '#101311' }}
                title="Stop generating"
              >
                <Square size={15} fill="currentColor" />
              </button>
            ) : (
              <button
                onClick={() => sendMessage()}
                disabled={!input.trim()}
                className="p-2.5 rounded-xl flex-shrink-0 transition-opacity disabled:opacity-40"
                style={{ background: 'var(--accent)', color: '#101311' }}
                title="Send message"
              >
                <Send size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Source & Context Drawer */}
      {showSources && (
        <SourceDrawer
          citations={activeCitations}
          selectedCitationId={selectedCitationId}
          documents={documents}
          selectedDocIds={selectedDocIds}
          onToggleDocFilter={handleToggleDocFilter}
          onClearDocFilter={() => setSelectedDocIds([])}
          onClose={() => setShowSources(false)}
        />
      )}
    </div>
  );
}
