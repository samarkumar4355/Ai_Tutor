import React, { useState } from 'react';
import {
  BookOpen,
  FlaskConical,
  MessageSquare,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  FolderKanban,
  Check,
  X,
} from 'lucide-react';
import type { Conversation, Workspace } from '@/types';

export type ActiveTab = 'tutor' | 'knowledge' | 'practice' | 'settings';

interface SidebarProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (id: string) => void;
  onCreateWorkspace: (name: string) => Promise<void>;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: string) => void;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  hasApiKey: boolean;
}

export function Sidebar({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  activeTab,
  onChangeTab,
  theme,
  onToggleTheme,
  hasApiKey,
}: SidebarProps) {
  const [creatingWs, setCreatingWs] = useState(false);
  const [wsName, setWsName] = useState('');

  const handleCreateWs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    await onCreateWorkspace(wsName.trim());
    setWsName('');
    setCreatingWs(false);
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: 'tutor', label: 'Tutor Chat', icon: MessageSquare },
    { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
    { id: 'practice', label: 'Practice Lab', icon: FlaskConical },
    { id: 'settings', label: 'Settings', icon: Settings, badge: !hasApiKey ? 'Key' : undefined },
  ];

  return (
    <aside
      className="w-64 flex-shrink-0 flex flex-col h-full border-r select-none"
      style={{ background: 'var(--sidebar)', borderColor: 'var(--border)' }}
    >
      {/* Brand header */}
      <div
        className="px-4 py-3.5 flex items-center justify-between border-b"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'rgba(199,245,138,0.14)', border: '1px solid rgba(199,245,138,0.3)' }}
          >
            <Sparkles size={16} style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <div className="font-display text-sm font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
              Lumina AI
            </div>
            <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
              Gemini Study Tutor
            </div>
          </div>
        </div>
        <button
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-1.5 rounded-lg transition-colors hover:opacity-80"
          style={{ background: 'var(--elevated)', color: 'var(--muted)' }}
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>

      {/* Workspace selector */}
      <div className="px-3 pt-3 pb-2">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--muted)' }}>
            <FolderKanban size={11} />
            Workspace
          </span>
          <button
            onClick={() => setCreatingWs((v) => !v)}
            className="text-[11px] flex items-center gap-0.5 hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            <Plus size={12} />
            New
          </button>
        </div>

        {creatingWs ? (
          <form onSubmit={handleCreateWs} className="flex items-center gap-1 mb-1">
            <input
              autoFocus
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="e.g. Linear Algebra"
              className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border outline-none"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
            <button
              type="submit"
              className="p-1.5 rounded-lg"
              style={{ background: 'var(--accent)', color: 'var(--bg)' }}
            >
              <Check size={12} />
            </button>
            <button
              type="button"
              onClick={() => setCreatingWs(false)}
              className="p-1.5 rounded-lg"
              style={{ background: 'var(--elevated)', color: 'var(--muted)' }}
            >
              <X size={12} />
            </button>
          </form>
        ) : (
          <select
            value={activeWorkspaceId}
            onChange={(e) => onSelectWorkspace(e.target.value)}
            className="w-full text-xs font-medium px-2.5 py-2 rounded-lg border outline-none cursor-pointer"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.document_count} docs)
              </option>
            ))}
          </select>
        )}
      </div>

      {/* New Chat button */}
      <div className="px-3 py-1.5">
        <button
          onClick={onNewChat}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-opacity hover:opacity-90"
          style={{ background: 'var(--accent)', color: '#101311' }}
        >
          <Plus size={14} />
          New Study Session
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="px-3 py-2 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChangeTab(item.id)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors"
              style={{
                background: active ? 'var(--elevated)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text)',
              }}
            >
              <span className="flex items-center gap-2.5">
                <Icon size={15} style={{ color: active ? 'var(--accent)' : 'var(--muted)' }} />
                {item.label}
              </span>
              {item.badge && (
                <span
                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                  style={{ background: 'rgba(211,166,107,0.18)', color: 'var(--amber)' }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Recent Conversations */}
      <div className="flex-1 overflow-y-auto px-3 pt-2 pb-3 border-t mt-1" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="px-1 mb-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
          Recent Sessions ({conversations.length})
        </div>
        {conversations.length === 0 ? (
          <p className="text-[11px] px-2 py-2" style={{ color: 'var(--muted)' }}>
            No sessions yet. Start asking a question!
          </p>
        ) : (
          <div className="space-y-1">
            {conversations.map((conv) => {
              const isSelected = activeTab === 'tutor' && conv.id === activeConversationId;
              return (
                <div
                  key={conv.id}
                  onClick={() => onSelectConversation(conv.id)}
                  className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors"
                  style={{
                    background: isSelected ? 'var(--surface)' : 'transparent',
                    border: isSelected ? '1px solid var(--border)' : '1px solid transparent',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-xs font-medium truncate"
                      style={{ color: isSelected ? 'var(--accent)' : 'var(--text)' }}
                    >
                      {conv.title}
                    </div>
                    <div className="text-[10px] capitalize mt-0.5" style={{ color: 'var(--muted)' }}>
                      {conv.tutor_mode.replace('_', ' ')} • {conv.message_count} msgs
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    title="Delete session"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/20 transition-opacity"
                    style={{ color: 'var(--muted)' }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
