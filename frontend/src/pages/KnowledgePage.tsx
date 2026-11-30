import React, { useRef, useState } from 'react';
import {
  FileText,
  Layers,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { DocumentChunk, StudyDocument } from '@/types';

interface KnowledgePageProps {
  workspaceId: string;
  documents: StudyDocument[];
  onRefresh: () => Promise<void>;
}

export function KnowledgePage({ workspaceId, documents, onRefresh }: KnowledgePageProps) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [inspectDoc, setInspectDoc] = useState<StudyDocument | null>(null);
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await api.uploadDocument(workspaceId, file);
        toast.success(`Uploaded & indexed ${file.name}`);
      }
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      await api.createNote(workspaceId, noteTitle.trim(), noteContent.trim());
      toast.success('Study note indexed!');
      setNoteTitle('');
      setNoteContent('');
      setShowNoteModal(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setSavingNote(false);
    }
  };

  const handleInspect = async (doc: StudyDocument) => {
    setInspectDoc(doc);
    setLoadingChunks(true);
    try {
      const list = await api.getDocumentChunks(doc.id);
      setChunks(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load chunks');
    } finally {
      setLoadingChunks(false);
    }
  };

  const handleReindex = async (docId: string) => {
    try {
      await api.reindexDocument(docId);
      toast.success('Document re-indexed');
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Re-index failed');
    }
  };

  const handleDelete = async (doc: StudyDocument) => {
    try {
      await api.deleteDocument(doc.id);
      toast.success(`Deleted ${doc.name}`);
      if (inspectDoc?.id === doc.id) setInspectDoc(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <header
        className="px-6 py-4 border-b flex items-center justify-between flex-shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h1 className="font-display text-lg font-semibold" style={{ color: 'var(--text)' }}>
            Knowledge Base
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
            Upload PDFs, Word docs, Markdown, or paste notes for hybrid vector + BM25 retrieval
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowNoteModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <Plus size={14} />
            Paste Notes
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: '#101311' }}
          >
            <Upload size={14} />
            {uploading ? 'Indexing...' : 'Upload File'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.csv,.json"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors"
          style={{
            background: dragOver ? 'rgba(199,245,138,0.06)' : 'var(--surface)',
            borderColor: dragOver ? 'var(--accent)' : 'var(--border)',
          }}
        >
          <Upload size={26} className="mx-auto mb-2.5" style={{ color: 'var(--accent)' }} />
          <div className="text-sm font-medium" style={{ color: 'var(--text)' }}>
            {uploading ? 'Extracting, chunking & indexing...' : 'Drop study files here or click to browse'}
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
            Supports PDF, DOCX, TXT, Markdown, CSV, and JSON
          </p>
        </div>

        {/* Document List */}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
            Indexed Materials ({documents.length})
          </h2>
          {documents.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center border text-xs"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--muted)' }}
            >
              No documents in this workspace yet. Upload a PDF or paste your study notes above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {documents.map((doc) => {
                const statusColor =
                  doc.status === 'indexed'
                    ? 'var(--success)'
                    : doc.status === 'bm25_only'
                    ? 'var(--amber)'
                    : 'var(--error)';
                return (
                  <div
                    key={doc.id}
                    className="rounded-xl p-4 border flex flex-col justify-between gap-3"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                          style={{ background: 'var(--elevated)' }}
                        >
                          <FileText size={16} style={{ color: 'var(--teal)' }} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate" style={{ color: 'var(--text)' }}>
                            {doc.name}
                          </div>
                          <div className="text-[11px] mt-0.5 flex flex-wrap items-center gap-2" style={{ color: 'var(--muted)' }}>
                            <span className="uppercase font-mono">{doc.file_type}</span>
                            <span>•</span>
                            <span>{formatSize(doc.file_size)}</span>
                            <span>•</span>
                            <span>{doc.chunk_count} chunks</span>
                            {doc.page_count > 1 && (
                              <>
                                <span>•</span>
                                <span>{doc.page_count} pages</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{
                          background: `${statusColor}20`,
                          color: statusColor,
                        }}
                        title={
                          doc.status === 'bm25_only'
                            ? 'Indexed with local BM25. Add Gemini API key & click Re-index for dense vector search.'
                            : doc.error_message || undefined
                        }
                      >
                        {doc.status === 'bm25_only' ? 'BM25 Only' : doc.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <button
                        onClick={() => handleInspect(doc)}
                        className="flex items-center gap-1 text-xs font-medium hover:underline"
                        style={{ color: 'var(--teal)' }}
                      >
                        <Layers size={12} />
                        Inspect Chunks
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleReindex(doc.id)}
                          title="Re-index document"
                          className="p-1.5 rounded-lg hover:opacity-80"
                          style={{ background: 'var(--elevated)', color: 'var(--muted)' }}
                        >
                          <RefreshCw size={13} />
                        </button>
                        <button
                          onClick={() => handleDelete(doc)}
                          title="Delete document"
                          className="p-1.5 rounded-lg hover:opacity-80"
                          style={{ background: 'var(--elevated)', color: 'var(--error)' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Paste Notes Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveNote}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-4"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold" style={{ color: 'var(--text)' }}>
                Add Study Notes
              </h3>
              <button type="button" onClick={() => setShowNoteModal(false)} style={{ color: 'var(--muted)' }}>
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>
                Title
              </label>
              <input
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="e.g. Week 3: Dynamic Programming"
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>
                Markdown or Plain Text Notes
              </label>
              <textarea
                required
                rows={8}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Paste lecture notes, definitions, or formulas..."
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none resize-y"
                style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium"
                style={{ background: 'var(--elevated)', color: 'var(--muted)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingNote}
                className="px-4 py-2 rounded-xl text-xs font-semibold"
                style={{ background: 'var(--accent)', color: '#101311' }}
              >
                {savingNote ? 'Indexing...' : 'Save & Index'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect Chunks Modal */}
      {inspectDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div
            className="w-full max-w-2xl max-h-[82vh] rounded-2xl border flex flex-col"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h3 className="font-display text-sm font-semibold" style={{ color: 'var(--text)' }}>
                  Chunks — {inspectDoc.name}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {chunks.length} chunks extracted
                </p>
              </div>
              <button onClick={() => setInspectDoc(null)} style={{ color: 'var(--muted)' }}>
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loadingChunks ? (
                <p className="text-xs" style={{ color: 'var(--muted)' }}>Loading chunks...</p>
              ) : (
                chunks.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl p-3.5 border text-xs"
                    style={{ background: 'var(--elevated)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center justify-between mb-1.5" style={{ color: 'var(--teal)' }}>
                      <span className="font-mono font-semibold">
                        Chunk #{c.chunk_index + 1}
                        {c.page_number ? ` • p.${c.page_number}` : ''}
                      </span>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--muted)' }}>
                        ~{c.token_count} tokens
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text)' }}>
                      {c.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
