import React from 'react';
import { ArrowRight, Layers, X } from 'lucide-react';
import type { RAGTrace } from '@/types';

interface RAGInspectorProps {
  trace: RAGTrace;
  onClose: () => void;
}

export function RAGInspector({ trace, onClose }: RAGInspectorProps) {
  const steps = [
    { label: 'Query', active: true },
    { label: 'Embed', active: trace.retrieval_method !== 'bm25' && trace.retrieval_method !== 'none' },
    { label: 'Hybrid Retrieve', active: (trace.retrieved_chunks?.length ?? 0) > 0 },
    { label: 'RRF Fuse', active: trace.retrieval_method === 'hybrid' },
    { label: 'Generate', active: true },
    { label: 'Cite', active: (trace.retrieved_chunks?.length ?? 0) > 0 },
  ];

  return (
    <div className="border-b px-5 py-3" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <Layers size={14} style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            RAG Pipeline Inspector
          </span>
          <span
            className="text-[10px] font-mono px-2 py-0.5 rounded uppercase"
            style={{ background: 'var(--elevated)', color: 'var(--teal)', border: '1px solid var(--border)' }}
          >
            {trace.retrieval_method}
          </span>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:opacity-80" style={{ color: 'var(--muted)' }}>
          <X size={14} />
        </button>
      </div>

      {/* Pipeline steps */}
      <div className="flex items-center gap-1.5 mb-3 overflow-x-auto">
        {steps.map((s, idx) => (
          <React.Fragment key={s.label}>
            <span
              className="text-[10px] font-medium px-2 py-1 rounded flex-shrink-0"
              style={{
                background: s.active ? 'rgba(199,245,138,0.12)' : 'var(--elevated)',
                border: `1px solid ${s.active ? 'rgba(199,245,138,0.32)' : 'var(--border)'}`,
                color: s.active ? 'var(--accent)' : 'var(--muted)',
              }}
            >
              {s.label}
            </span>
            {idx < steps.length - 1 && <ArrowRight size={10} style={{ color: 'var(--muted)', flexShrink: 0 }} />}
          </React.Fragment>
        ))}
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[
          { label: 'Retrieved', value: String(trace.retrieved_chunks?.length ?? 0) },
          { label: 'Context Tokens', value: trace.context_tokens.toLocaleString() },
          { label: 'Retrieval Time', value: `${trace.retrieval_latency_ms}ms` },
          { label: 'Generation Time', value: trace.generation_latency_ms ? `${trace.generation_latency_ms}ms` : '—' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg px-2.5 py-1.5 text-center"
            style={{ background: 'var(--elevated)', border: '1px solid var(--border)' }}
          >
            <div className="font-mono text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              {stat.value}
            </div>
            <div className="text-[10px]" style={{ color: 'var(--muted)' }}>
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Retrieved chunks preview */}
      {trace.retrieved_chunks && trace.retrieved_chunks.length > 0 && (
        <div className="space-y-1.5 max-h-36 overflow-y-auto">
          {trace.retrieved_chunks.map((c, idx) => (
            <div
              key={c.id}
              className="rounded-lg px-3 py-2 text-[11px] flex items-start gap-2.5"
              style={{ background: 'var(--elevated)', border: '1px solid var(--border)' }}
            >
              <span
                className="w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold flex-shrink-0"
                style={{ background: 'rgba(199,245,138,0.15)', color: 'var(--accent)' }}
              >
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium truncate" style={{ color: 'var(--text)' }}>
                    {c.document_name}
                    {c.page_number ? ` (p.${c.page_number})` : ''}
                  </span>
                  <span className="font-mono text-[10px] flex-shrink-0" style={{ color: 'var(--teal)' }}>
                    dense:{c.dense_score.toFixed(2)} bm25:{c.sparse_score.toFixed(2)}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2" style={{ color: 'var(--muted)' }}>
                  {c.excerpt}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
