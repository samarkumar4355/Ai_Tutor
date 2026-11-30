import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  Bookmark,
  Check,
  Copy,
  FileText,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  User,
} from 'lucide-react';
import type { ChatMessage, Citation } from '@/types';

interface MessageBubbleProps {
  message: ChatMessage;
  onSelectCitation: (citation: Citation) => void;
  onFollowUp: (question: string) => void;
  onFeedback: (messageId: string, fb: 'positive' | 'negative' | null) => void;
  onToggleBookmark: (messageId: string) => void;
}

export function MessageBubble({
  message,
  onSelectCitation,
  onFollowUp,
  onFeedback,
  onToggleBookmark,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (isUser) {
    return (
      <div className="flex justify-end gap-3">
        <div
          className="max-w-[78%] rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed"
          style={{
            background: 'var(--elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text)',
          }}
        >
          <div className="whitespace-pre-wrap">{message.content}</div>
        </div>
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <User size={15} style={{ color: 'var(--muted)' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
        style={{
          background: 'rgba(199,245,138,0.12)',
          border: '1px solid rgba(199,245,138,0.28)',
        }}
      >
        <Sparkles size={15} style={{ color: 'var(--accent)' }} />
      </div>

      <div className="flex-1 min-w-0">
        <div
          className="rounded-2xl rounded-tl-sm px-5 py-4"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          {message.isStreaming && !message.content ? (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
              <span className="inline-block w-2 h-2 rounded-full animate-pulse" style={{ background: 'var(--accent)' }} />
              Thinking & retrieving context...
            </div>
          ) : (
            <div className="prose-tutor">
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {message.content}
              </ReactMarkdown>
            </div>
          )}

          {/* Citations bar */}
          {message.citations && message.citations.length > 0 && !message.isStreaming && (
            <div className="mt-4 pt-3 border-t flex flex-wrap items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <span className="text-[11px] font-medium mr-1" style={{ color: 'var(--muted)' }}>
                Sources:
              </span>
              {message.citations.map((cit) => (
                <button
                  key={cit.id}
                  onClick={() => onSelectCitation(cit)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors hover:opacity-90"
                  style={{
                    background: 'var(--elevated)',
                    border: '1px solid var(--border)',
                    color: 'var(--teal)',
                  }}
                >
                  <FileText size={11} />
                  <span>
                    [{cit.source_number}] {cit.document_name}
                    {cit.page_number ? ` p.${cit.page_number}` : ''}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Action bar */}
          {!message.isStreaming && message.content && (
            <div className="mt-3 pt-2.5 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1">
                <button
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] transition-colors hover:opacity-80"
                  style={{ color: 'var(--muted)' }}
                >
                  {copied ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Copy size={12} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  onClick={() => onFeedback(message.id, message.feedback === 'positive' ? null : 'positive')}
                  className="p-1 rounded transition-colors"
                  style={{ color: message.feedback === 'positive' ? 'var(--accent)' : 'var(--muted)' }}
                  title="Helpful"
                >
                  <ThumbsUp size={13} />
                </button>
                <button
                  onClick={() => onFeedback(message.id, message.feedback === 'negative' ? null : 'negative')}
                  className="p-1 rounded transition-colors"
                  style={{ color: message.feedback === 'negative' ? 'var(--error)' : 'var(--muted)' }}
                  title="Needs improvement"
                >
                  <ThumbsDown size={13} />
                </button>
                <button
                  onClick={() => onToggleBookmark(message.id)}
                  className="p-1 rounded transition-colors"
                  style={{ color: message.is_bookmarked ? 'var(--amber)' : 'var(--muted)' }}
                  title="Bookmark response"
                >
                  <Bookmark size={13} fill={message.is_bookmarked ? 'currentColor' : 'none'} />
                </button>
              </div>
              {message.tutor_mode && (
                <span className="text-[10px] capitalize px-2 py-0.5 rounded" style={{ background: 'var(--elevated)', color: 'var(--muted)' }}>
                  {message.tutor_mode.replace('_', ' ')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Follow-up suggestions */}
        {!message.isStreaming && message.follow_ups && message.follow_ups.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {message.follow_ups.map((q) => (
              <button
                key={q}
                onClick={() => onFollowUp(q)}
                className="text-xs px-3 py-1.5 rounded-full transition-colors hover:opacity-90"
                style={{
                  background: 'var(--elevated)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
