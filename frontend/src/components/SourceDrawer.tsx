import { BookOpen, CheckSquare, FileText, Square, X } from 'lucide-react';
import type { Citation, StudyDocument } from '@/types';

interface SourceDrawerProps {
  citations: Citation[];
  selectedCitationId: string | null;
  documents: StudyDocument[];
  selectedDocIds: string[];
  onToggleDocFilter: (docId: string) => void;
  onClearDocFilter: () => void;
  onClose: () => void;
}

export function SourceDrawer({
  citations,
  selectedCitationId,
  documents,
  selectedDocIds,
  onToggleDocFilter,
  onClearDocFilter,
  onClose,
}: SourceDrawerProps) {
  return (
    <aside
      className="w-80 flex-shrink-0 border-l flex flex-col h-full"
      style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
    >
      <div
        className="px-4 py-3 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <BookOpen size={14} style={{ color: 'var(--teal)' }} />
          <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
            Sources & Context
          </span>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:opacity-80" style={{ color: 'var(--muted)' }}>
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Document Scope Filter */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Active Study Scope ({selectedDocIds.length === 0 ? 'All Docs' : `${selectedDocIds.length} selected`})
            </span>
            {selectedDocIds.length > 0 && (
              <button onClick={onClearDocFilter} className="text-[10px] hover:underline" style={{ color: 'var(--accent)' }}>
                Reset
              </button>
            )}
          </div>
          {documents.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              No study documents uploaded yet. Upload PDFs or notes in Knowledge Base.
            </p>
          ) : (
            <div className="space-y-1 max-h-44 overflow-y-auto">
              {documents.map((doc) => {
                const checked = selectedDocIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    onClick={() => onToggleDocFilter(doc.id)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors"
                    style={{
                      background: checked ? 'var(--elevated)' : 'transparent',
                      border: `1px solid ${checked ? 'var(--border)' : 'transparent'}`,
                      color: 'var(--text)',
                    }}
                  >
                    {checked ? (
                      <CheckSquare size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    ) : (
                      <Square size={13} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                    )}
                    <span className="truncate flex-1">{doc.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cited Passages */}
        <div className="border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-[10px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--muted)' }}>
            Retrieved Excerpts ({citations.length})
          </div>
          {citations.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Ask a question or click any [Source N] badge in a message to inspect grounded excerpts here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {citations.map((cit) => {
                const isActive = cit.id === selectedCitationId;
                return (
                  <div
                    key={cit.id}
                    className="rounded-xl p-3 text-xs transition-all"
                    style={{
                      background: 'var(--surface)',
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-semibold truncate" style={{ color: 'var(--accent)' }}>
                        <FileText size={12} />
                        [Source {cit.source_number}] {cit.document_name}
                      </span>
                      {cit.page_number && (
                        <span className="text-[10px] font-mono flex-shrink-0" style={{ color: 'var(--muted)' }}>
                          p.{cit.page_number}
                        </span>
                      )}
                    </div>
                    {cit.section_title && (
                      <div className="text-[10px] mb-1 font-medium" style={{ color: 'var(--teal)' }}>
                        {cit.section_title}
                      </div>
                    )}
                    <p className="text-[11px] leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--muted)' }}>
                      {cit.excerpt}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
